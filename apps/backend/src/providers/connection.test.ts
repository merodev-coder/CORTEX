import { expect, it } from 'vitest';
import { createServer } from 'node:http';
import { Connection, chatUrl } from './connection.js';
import { OllamaProvider } from './ollama-provider.js';

it('accepts a compatible endpoint without Ollama and isolates provider sessions', async () => {
  const received: string[] = [];
  const server = createServer(async (req,res)=>{
    received.push(req.url!,req.headers.authorization!);
    for await (const chunk of req) received.push(String(chunk));
    res.end(JSON.stringify({choices:[{message:{content:'connected'}}]}));
  });
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const conn = new Connection(new OllamaProvider());
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No address');
    const config = {url:'http://127.0.0.1:'+address.port+'/v1',model:'test',key:'fixture',consent:true};
    expect(()=>conn.configure({...config,consent:false})).toThrow();
    conn.configure(config);
    const model = (await conn.listModels())[0]!;
    const messages = [{role:'user' as const,content:'Hello'}];
    const answers = [];
    for await (const text of conn.stream({model,messages})) answers.push(text);
    expect(answers).toEqual(['connected']);
    expect(received.slice(0,2)).toEqual(['/v1/chat/completions','Bearer fixture']);
    expect(JSON.parse(received[2]!)).toMatchObject({model:'test',messages});
    expect(JSON.stringify(conn.info)).not.toContain('fixture');
    conn.configure({...config,url:'https://example.com'});
    await expect(conn.chat({model,messages})).rejects.toThrow();
    conn.configure(null);
    expect(conn.info).toBeNull();
    for (const url of ['http://example.com','https://name:key@example.com','file:///temp','https://example.com?key=x']) {
      expect(()=>chatUrl(url)).toThrow();
    }
  } finally { server.close(); }
});
