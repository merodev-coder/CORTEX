// Only explicit project requests select one of these local, dependency-free templates.
const templates={
  javascript:[
    {name:'index.js',content:'export function greet(name) {\n  return "Hello, " + name + "!";\n}\n\nconsole.log(greet("World"));\n'},
    {name:'package.json',content:JSON.stringify({private:true,type:'module',scripts:{start:'node index.js',test:'node --test'}},null,2)+'\n'},
    {name:'index.test.js',content:'import test from "node:test";\nimport assert from "node:assert/strict";\nimport { greet } from "./index.js";\n\ntest("greets by name", () => {\n  assert.equal(greet("Pixel"), "Hello, Pixel!");\n});\n'},
    {name:'README.md',content:'# JavaScript starter\n\nRun `node index.js` to start or `node --test` to run the test. No dependencies required.\n'}
  ],
  python:[
    {name:'main.py',content:'def greet(name: str) -> str:\n    return f"Hello, {name}!"\n\n\nif __name__ == "__main__":\n    print(greet("World"))\n'},
    {name:'test_main.py',content:'import unittest\n\nfrom main import greet\n\n\nclass GreetingTests(unittest.TestCase):\n    def test_name(self):\n        self.assertEqual(greet("Pixel"), "Hello, Pixel!")\n'},
    {name:'README.md',content:'# Python starter\n\nRun `python main.py` to start or `python -m unittest` to run the test. No dependencies required.\n'}
  ]
};

export function projectPlan(text:string){
  const match=/^(?:please )?(?:create|make|start|build|scaffold) (?:me )?(?:a )?(?:new )?(node(?:\.| )?js|node|javascript|js|python) (?:starter )?project (?:called |named )?([\p{L}\p{N}][\p{L}\p{N}_ -]{0,78})$/iu.exec(
    text.trim().replace(/[.!?]+$/,'').replace(/["“”]/g,'').replace(/^(?:can|could|would) you /i,''));
  if(!match||/\b(?:and|with|then|on|in|under|inside|that|using|called|named)\b/i.test(match[2]))return;
  return {action:'folder',name:match[2],files:templates[match[1].toLowerCase()==='python'?'python':'javascript']};
}
