import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, CalcError } from './math-engine.js';
const near=(actual,expected,tolerance=1e-11)=>assert.ok(Math.abs(actual-expected)<=tolerance,`${actual} ≉ ${expected}`);

test('basic arithmetic, precedence, and nested grouping',()=>{
  assert.equal(evaluate('2 + 3 × 4'),14);assert.equal(evaluate('(2 + (3 * 4)) / 2'),7);assert.equal(evaluate('2^3^2'),512);assert.equal(evaluate('-2^2'),-4);assert.equal(evaluate('(-2)^2'),4);
});
test('implicit multiplication, constants, and scientific notation',()=>{
  near(evaluate('2π'),2*Math.PI);assert.equal(evaluate('2(3+4)'),14);assert.equal(evaluate('2e3'),2000);assert.equal(evaluate('1.25e-3'),.00125);assert.equal(evaluate('ans + 2',{ans:40}),42);
});
test('trigonometric functions in degrees and radians',()=>{
  near(evaluate('sin(30)'),.5);near(evaluate('cos(π)',{angle:'rad'}),-1);near(evaluate('tan(45)'),1);near(evaluate('asin(1)'),90);near(evaluate('acos(0)',{angle:'rad'}),Math.PI/2);near(evaluate('atan(1)'),45);
});
test('hyperbolic, logarithmic, roots, absolute value and base logarithm',()=>{
  near(evaluate('sinh(1)'),Math.sinh(1));assert.equal(evaluate('tanh(0)'),0);assert.equal(evaluate('ln(e)'),1);assert.equal(evaluate('log(1000)'),3);assert.equal(evaluate('log(8,2)'),3);assert.equal(evaluate('sqrt(81)'),9);assert.equal(evaluate('cbrt(-27)'),-3);assert.equal(evaluate('abs(-4)'),4);
});
test('factorials, percentages, modulus and unary signs',()=>{assert.equal(evaluate('5!'),120);assert.equal(evaluate('50%'),.5);assert.equal(evaluate('17 mod 5'),2);assert.equal(evaluate('−4 + +6'),2);});
test('invalid domains, incomplete expressions, and division by zero fail safely',()=>{
  for(const expression of ['1/0','7 mod 0','sqrt(-1)','ln(0)','log(-2)','asin(2)','tan(90)','(-1)!','171!','1+','(2+3','2**3','window.alert(1)'])assert.throws(()=>evaluate(expression),CalcError,expression);
});
test('large and tiny values remain finite and accurate',()=>{assert.equal(evaluate('1e100 × 1e-100'),1);assert.equal(evaluate('1e-250 / 1e50'),1e-300);assert.throws(()=>evaluate('1e308^2'),CalcError);});
