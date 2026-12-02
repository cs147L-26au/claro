import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Evaluate the actual JSX condition from each screen without mounting its
// network/storage hooks. View children must never receive a raw error string.
function retryChild(file, label, state) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  function visit(node) {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'Button' &&
        node.attributes.properties.some(attribute => ts.isJsxAttribute(attribute) &&
          attribute.name.getText(ast) === 'label' && attribute.initializer?.text === label)) {
      let parent = node.parent;
      while (parent && !ts.isJsxExpression(parent)) parent = parent.parent;
      expression = parent.expression.getText(ast);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.ok(expression, `Missing ${label} conditional`);
  const code = ts.transpileModule(`result = (${expression});`, {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const context = {
    ...state, result: undefined, Button: 'Button',
    React: { createElement: (type, props) => ({ type, props }) },
  };
  vm.runInNewContext(code, context);
  return context.result;
}

test('decision retry renders no text child when there is no error', () => {
  const render = state => retryChild('../src/app/task/[id]/decision.tsx', 'Try again', {
    loading: false, busy: false, ready: null, error: '', ...state,
  });
  assert.equal(render({}), false);
  assert.equal(render({ ready: {} }), false);
  assert.equal(render({ error: 'Request failed' }).type, 'Button');
  assert.equal(render({ error: 'Request failed', busy: true }), false);
});

test('autosave retry renders no text child when there is no error', () => {
  const render = error => retryChild('../src/components/PriorityEditor.tsx', 'Retry saving', {
    autoSave: true, saving: false, error,
  });
  assert.equal(render(''), false);
  assert.equal(render('Save failed').type, 'Button');
});
