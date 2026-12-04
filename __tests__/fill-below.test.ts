// By amount: type one person's part, and what is left is shared by the people below
// them. Nobody above ever changes.
import { fillBelow } from '../src/money';

const order = ['x', 'y', 'z'];
const total = 33000; // Rs 330

test('x types 100: y and z share the 230 left', () => {
  expect(fillBelow(total, order, {}, 'x', '100')).toEqual({ x: '100', y: '115', z: '115' });
});

test('then y types 130: only z changes, to the 100 left; x stays', () => {
  const a = fillBelow(total, order, {}, 'x', '100');
  expect(fillBelow(total, order, a, 'y', '130')).toEqual({ x: '100', y: '130', z: '100' });
});

test('the last person changes no one', () => {
  const a = { x: '100', y: '130', z: '100' };
  expect(fillBelow(total, order, a, 'z', '90')).toEqual({ x: '100', y: '130', z: '90' });
});

test('more than the total above: the people below get 0', () => {
  expect(fillBelow(total, order, {}, 'x', '400')).toEqual({ x: '400', y: '0', z: '0' });
});

test('no total yet: only what was typed', () => {
  expect(fillBelow(0, order, {}, 'x', '100')).toEqual({ x: '100' });
});
