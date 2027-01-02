// Każdy tekst okna odtwarzacza Windows i Androida musi mieć wszystkie języki.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const code = fs.readFileSync(path.join(__dirname, 'native/Program.cs'), 'utf8'), words = fs.readFileSync(path.join(__dirname, 'native/Words.cs'), 'utf8');
const rows = new Map([...words.matchAll(/^\s*\["([^"]+)"\] = new\[\] \{ (.*) \},$/gm)].map(m => [m[1], m[2].match(/"[^"]*"/g).length]));
const used = [...code.matchAll(/(?<![\w.])T\("([^"]*)"/g)].map(m => m[1]);
let bad = used.filter(k => rows.get(k) !== 13);
if (used.length < 25) bad.push('za mało tekstów: ' + used.length);
const res = path.join(root, 'android/app/src/main/res'), names = f => [...fs.readFileSync(f, 'utf8').matchAll(/<string name="(\w+)"/g)].map(m => m[1]).filter(n => /^(subs|ab|local|play)_/.test(n));
const base = names(path.join(res, 'values/strings.xml')), langs = fs.readdirSync(res).filter(d => /^values-[a-z]{2}$/.test(d));
if (langs.length !== 13) bad.push('języki: ' + langs.length);
for (const l of langs) { const n = new Set(names(path.join(res, l, 'strings.xml'))); bad.push(...base.filter(k => !n.has(k)).map(k => l + ' ' + k)); }
if (bad.length) { console.error('Brak tłumaczeń:', bad); process.exit(1); }
console.log('Tłumaczenia kompletne:', used.length, 'tekstów Windows,', base.length, 'tekstów Androida');
