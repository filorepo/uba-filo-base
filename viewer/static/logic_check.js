/* Small classical propositional verifier. Deliberately no eval() or LLM. */
((root) => {
  function parse(source) {
    if (!source.trim() || source.length > 2000) throw new Error("Ingresá una fórmula de hasta 2000 caracteres.");
    const tokens = [];
    const pattern = /\s*(<->|->|[A-Za-z][A-Za-z0-9_]*|[()¬~!∧&∨|→↔⊤⊥])/y;
    let pos = 0;
    while (pos < source.length) {
      if (!source.slice(pos).trim()) break;
      pattern.lastIndex = pos;
      const match = pattern.exec(source);
      if (!match) throw new Error(`Símbolo no admitido en posición ${pos + 1}. Sólo lógica proposicional.`);
      tokens.push(({"<->":"↔", "->":"→", "~":"¬", "!":"¬", "&":"∧", "|":"∨"})[match[1]] || match[1]);
      pos = pattern.lastIndex;
    }
    if (tokens.length > 256) throw new Error("Fórmula demasiado extensa para este verificador.");
    let index = 0;
    const precedence = {"↔":1, "→":2, "∨":3, "∧":4};
    function expression(min = 0, depth = 0) {
      if (depth > 64) throw new Error("Demasiados niveles de paréntesis.");
      const token = tokens[index++];
      let node;
      if (token === "¬") node = ["¬", expression(5, depth + 1)];
      else if (token === "(") {
        node = expression(0, depth + 1);
        if (tokens[index++] !== ")") throw new Error("Falta cerrar un paréntesis.");
      } else if (token && (/^[A-Za-z]/.test(token) || token === "⊤" || token === "⊥")) node = ["atom", token];
      else throw new Error("Se esperaba una proposición o un paréntesis.");
      while ((precedence[tokens[index]] || 0) > min) {
        const op = tokens[index++];
        node = [op, node, expression(precedence[op] - (op === "→" ? 1 : 0), depth + 1)];
      }
      return node;
    }
    const result = expression();
    if (index !== tokens.length) throw new Error("Hay símbolos o paréntesis sobrantes.");
    return result;
  }
  function evaluate(node, values) {
    const [op, a, b] = node;
    if (op === "atom") return a === "⊤" ? true : a === "⊥" ? false : values[a];
    if (op === "¬") return !evaluate(a, values);
    const x = evaluate(a, values), y = evaluate(b, values);
    return op === "∧" ? x && y : op === "∨" ? x || y : op === "→" ? !x || y : x === y;
  }
  function check(premises, conclusion) {
    if (premises.length > 12000) throw new Error("Demasiadas premisas.");
    const raw = premises.split(/\n/).map(s => s.trim()).filter(Boolean);
    if (raw.length > 20) throw new Error("Máximo 20 premisas.");
    const trees = raw.map(parse), target = parse(conclusion), atoms = new Set();
    const collect = node => { if (node[0] === "atom") { if (!/[⊤⊥]/.test(node[1])) atoms.add(node[1]); } else node.slice(1).forEach(collect); };
    [...trees, target].forEach(collect);
    if (atoms.size > 8) throw new Error("Máximo 8 variables proposicionales.");
    const names = [...atoms].sort();
    for (let i = 0; i < 2 ** names.length; i++) {
      const values = Object.fromEntries(names.map((n,j) => [n, Boolean(i & (1 << j))]));
      if (trees.every(t => evaluate(t, values)) && !evaluate(target, values)) return {valid:false, counterexample:values};
    }
    return {valid:true, counterexample:null};
  }
  const api = {parse, check};
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LogicCheck = api;
})(typeof window === "object" ? window : globalThis);
