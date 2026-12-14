const FUNCTION_NAMES = new Set(['sin','cos','tan','asin','acos','atan','sinh','cosh','tanh','ln','log','sqrt','cbrt','abs','floor','ceil']);
export class CalcError extends Error {}

function tokenize(source) {
  const s = source.replaceAll('×','*').replaceAll('÷','/').replaceAll('−','-').replaceAll('π','pi').replaceAll('√','sqrt');
  const tokens = []; let i = 0;
  while (i < s.length) {
    if (/\s/.test(s[i])) { i++; continue; }
    const rest = s.slice(i);
    const number = rest.match(/^(?:(?:\d+\.?\d*)|(?:\.\d+))(?:[eE][+-]?\d+)?/);
    if (number) { const value = Number(number[0]); if (!Number.isFinite(value)) throw new CalcError('That number is too large.'); tokens.push({type:'number',value}); i += number[0].length; continue; }
    const identifier = rest.match(/^[a-zA-Z]+/);
    if (identifier) { const name = identifier[0].toLowerCase();
      if (name === 'pi' || name === 'e' || name === 'ans') tokens.push({type:'constant',value:name});
      else if (name === 'mod') tokens.push({type:'op',value:'mod'});
      else if (FUNCTION_NAMES.has(name)) tokens.push({type:'function',value:name});
      else throw new CalcError(`Unknown function or symbol “${identifier[0]}”.`);
      i += identifier[0].length; continue;
    }
    if ('+-*/^!%()'.includes(s[i])) { const c=s[i++]; tokens.push({type:c==='('? 'left': c===')'?'right': c==='!'||c==='%'?'postfix':'op',value:c}); continue; }
    if(s[i]===','){tokens.push({type:'comma',value:','});i++;continue;}
    throw new CalcError(`I don’t recognise “${s[i]}”.`);
  }
  return tokens;
}
const factorial = (n) => { if(n<0||!Number.isInteger(n))throw new CalcError('Factorial needs a non-negative whole number.');if(n>170)throw new CalcError('Factorial is limited to 170 to avoid overflow.');let r=1;for(let i=2;i<=n;i++)r*=i;return r; };
function applyFunction(fn,x,y,angle){const toRad=(a)=>angle==='deg'?a*Math.PI/180:a;const fromRad=(a)=>angle==='deg'?a*180/Math.PI:a;let result;
  switch(fn){case'sin':result=Math.sin(toRad(x));break;case'cos':result=Math.cos(toRad(x));break;case'tan':if(Math.abs(Math.cos(toRad(x)))<1e-15)throw new CalcError('Tangent is undefined at this angle.');result=Math.tan(toRad(x));break;
    case'asin':if(x < -1||x>1)throw new CalcError('Inverse sine needs a value between −1 and 1.');result=fromRad(Math.asin(x));break;case'acos':if(x < -1||x>1)throw new CalcError('Inverse cosine needs a value between −1 and 1.');result=fromRad(Math.acos(x));break;case'atan':result=fromRad(Math.atan(x));break;
    case'sinh':result=Math.sinh(x);break;case'cosh':result=Math.cosh(x);break;case'tanh':result=Math.tanh(x);break;case'ln':if(x<=0)throw new CalcError('Natural logarithm needs a positive number.');result=Math.log(x);break;case'log':if(y!==undefined){if(x<=0||y<=0||y===1)throw new CalcError('Logarithm needs a positive value and a positive base other than 1.');result=Math.log(x)/Math.log(y);}else{if(x<=0)throw new CalcError('Logarithm needs a positive number.');result=Math.log10(x);}break;
    case'sqrt':if(x<0)throw new CalcError('Square root needs a non-negative number.');result=Math.sqrt(x);break;case'cbrt':result=Math.cbrt(x);break;case'abs':result=Math.abs(x);break;case'floor':result=Math.floor(x);break;case'ceil':result=Math.ceil(x);break;default:throw new CalcError('Unsupported function.');}
  if(!Number.isFinite(result))throw new CalcError('The result is outside the supported number range.');return result;
}

export function evaluate(source, {angle='deg', ans=0}={}) {
  const tokens=tokenize(source);if(!tokens.length)throw new CalcError('Enter an expression to calculate.');let pos=0;
  const peek=()=>tokens[pos], take=()=>tokens[pos++];
  const require=(type,message)=>{if(!peek()||peek().type!==type)throw new CalcError(message);return take();};
  const isAtomStart=(t)=>t&&(t.type==='number'||t.type==='constant'||t.type==='left'||t.type==='function');
  function add(){let v=multiply();while(peek()?.type==='op'&&(peek().value==='+'||peek().value==='-')){const op=take().value,b=multiply();v=op==='+'?v+b:v-b;}return v;}
  function multiply(){let v=unary();while(true){const t=peek();if(t?.type==='op'&&['*','/','mod'].includes(t.value)){take();const b=unary();if((t.value==='/'||t.value==='mod')&&b===0)throw new CalcError(t.value==='/'?'Cannot divide by zero.':'Modulus by zero is undefined.');v=t.value==='*'?v*b:t.value==='/'?v/b:v%b;}else if(isAtomStart(t)){v*=unary();}else break;}return v;}
  function unary(){if(peek()?.type==='op'&&(peek().value==='+'||peek().value==='-')){const sign=take().value,v=unary();return sign==='-'?-v:v;}return power();}
  function power(){let v=postfix();if(peek()?.type==='op'&&peek().value==='^'){take();const exp=unary();if(v===0&&exp<0)throw new CalcError('Zero cannot be raised to a negative power.');v=Math.pow(v,exp);}return v;}
  function postfix(){let v=atom();while(peek()?.type==='postfix'){const op=take().value;v=op==='%'?v/100:factorial(v);}return v;}
  function atom(){const t=peek();if(!t)throw new CalcError('Complete the expression to see its result.');
    if(t.type==='number'){take();return t.value;}if(t.type==='constant'){take();return t.value==='pi'?Math.PI:t.value==='e'?Math.E:ans;}
    if(t.type==='left'){take();const v=add();require('right','Add a closing parenthesis.');return v;}
    if(t.type==='function'){const fn=take().value;require('left',`Add an opening parenthesis after ${fn}.`);const a=add();let b;if(peek()?.type==='comma'){take();b=add();}require('right','Add a closing parenthesis.');return applyFunction(fn,a,b,angle);}
    throw new CalcError('Check the expression near this point.');}
  const value=add();if(pos<tokens.length){if(peek().type==='right')throw new CalcError('There is an extra closing parenthesis.');throw new CalcError('Check the operators in this expression.');}
  if(Number.isNaN(value))throw new CalcError('This operation has no real-number result.');if(!Number.isFinite(value))throw new CalcError('The result is outside the supported number range.');return value;
}
