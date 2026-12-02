const fs = require("node:fs");
const file = process.argv[2];
const b = fs.readFileSync(file);
const bad = [];
for (let i = 0; i < b.length; i++) {
  if (b[i] < 0x80) continue;
  const n = b[i] >= 0xf0 ? 4 : b[i] >= 0xe0 ? 3 : b[i] >= 0xc0 ? 2 : 1;
  let ok = n > 1;
  for (let k = 1; k < n && ok; k++) if (i + k >= b.length || (b[i + k] & 0xc0) !== 0x80) ok = false;
  if (ok) i += n - 1; else bad.push(i);
}
console.log("invalid bytes:", bad.length, bad.slice(0, 20).join(","));
for (const i of bad.slice(0, 8)) console.log(i, JSON.stringify(b.slice(Math.max(0, i - 60), i + 30).toString("latin1")));
if (process.argv[3] === "--fix" && bad.length) {
  // Replace each invalid byte with "·"-safe ASCII fallback: treat as Windows-1252 and re-encode as UTF-8.
  const out = [];
  const badSet = new Set(bad);
  const cp1252 = { 0x85: "…", 0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—", 0xb7: "·" };
  for (let i = 0; i < b.length; i++) {
    if (badSet.has(i)) out.push(Buffer.from(cp1252[b[i]] ?? String.fromCharCode(b[i]), "utf8"));
    else out.push(Buffer.from([b[i]]));
  }
  fs.writeFileSync(file, Buffer.concat(out));
  console.log("fixed");
}
