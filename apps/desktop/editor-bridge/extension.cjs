const vscode = require('vscode');
const fs = require('node:fs');
const path = require('node:path');

// Publish metadata only. No file contents, selections, commands or network access.
exports.activate = context => {
  if (!process.env.LOCALAPPDATA) return;
  const dir = path.join(process.env.LOCALAPPDATA, 'PixelEditorLink');
  fs.mkdirSync(dir, {recursive:true});
  const state = path.join(dir, process.pid+'.json');
  let focused = vscode.window.state.focused ? Date.now() : 0;
  let last;
  function publish() {
    const doc = vscode.window.activeTextEditor?.document;
    const current = JSON.stringify({
      focused,
      path: doc?.uri.scheme === 'file' ? doc.uri.fsPath : '',
      dirty: !doc || doc.isDirty,
      version: doc?.version ?? 0
    });
    if (last === current) return;
    fs.writeFileSync(state+'.tmp',current);
    fs.renameSync(state+'.tmp',state);
    last = current;
  }
  context.subscriptions.push(
    vscode.window.onDidChangeWindowState(s => {
      if (s.focused) focused = Date.now();
      publish();
    }),
    vscode.window.onDidChangeActiveTextEditor(publish),
    vscode.workspace.onDidChangeTextDocument(e => {
      if (e.document === vscode.window.activeTextEditor?.document && (!e.document.isDirty || !last || !JSON.parse(last).dirty)) publish();
    }),
    vscode.workspace.onDidSaveTextDocument(publish),
    {dispose(){fs.rmSync(state,{force:true})}}
  );
  publish();
};
