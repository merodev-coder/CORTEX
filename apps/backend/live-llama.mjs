import assert from 'node:assert/strict';
import { buildApp } from './dist/app.js';
import { OllamaProvider } from './dist/providers/ollama-provider.js';
import { openDatabase } from './dist/db/client.js';
import { ConversationService } from './dist/conversations/conversation-service.js';
import { AgentPlanner } from './dist/agent/agent-planner.js';
import { TaskService } from './dist/tasks/task-service.js';
import { randomUUID } from 'node:crypto';

const { client, db } = await openDatabase(':memory:');
const ollama = new OllamaProvider();
const conversations = new ConversationService(db, ollama);
const tasks = new TaskService(db);
const planner = new AgentPlanner(conversations, ollama);
const apiToken = randomUUID();
const app = buildApp({ conversations, ollama, tasks, planner, apiToken });
async function post(url, payload) {
  const res = await app.inject({ method: 'POST', url, payload, headers: { authorization: 'Bearer ' + apiToken } });
  assert.equal(res.statusCode, 200, res.body);
  return res.json();
}
try {
  const { id, model } = await conversations.create();
  const { history } = await conversations.appendUserMessage(id, 'Suggest a two-word name for a reading club. Reply with the name only.');
  let answer = '';
  for await (const part of ollama.stream({ model, messages: history })) answer += part;
  assert.ok(answer.trim());
  await conversations.saveAssistantMessage(id, model, answer);
  assert.equal((await conversations.get(id)).messages.length, 2);
  console.log(model, 'stream and conversation saved');
  const { plan } = await post('/conversations/' + id + '/plan', { goal: 'Plan a reading club invitation in exactly two short writing steps. Give steps as an array of strings.' });
  assert.ok(plan.steps.length);
  const queue = await tasks.createMany([...plan.steps.slice(0, 2), 'Write a one-sentence draft based on the preceding step.'].slice(0, 2), id);
  let previousId = null;
  for (const step of queue) {
    const { task } = await post('/tasks/' + step.id + '/draft', { previousId });
    assert.equal(task.state, 'completed');
    assert.ok((await tasks.get(task.id)).result.trim());
    previousId = task.id;
  }
  console.log('Real model plan and two dependent drafts verified');
} finally {
  await app.close();
  client.close();
}
