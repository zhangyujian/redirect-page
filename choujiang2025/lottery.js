export const MAX_PEOPLE = 20000;
export const MAX_WINNERS = 100;
export const MAX_PRIZES = 30;

export function numbers(n) {
  if (!Number.isInteger(n) || n < 1 || n > MAX_PEOPLE) throw Error('编号人数应为 1 至 20000 的整数');
  const width = Math.max(3, String(n).length);
  return Array.from({length:n}, (_,i) => String(i+1).padStart(width, '0'));
}

export function defaults() {
  return {
    title:'鹏源年会抽奖', people:numbers(100), selected:'三等奖',
    prizes:['三等奖','二等奖','一等奖','特等奖','幸运奖'].map(name => ({name,count:1})),
    rounds:[]
  };
}

export function parseNames(text) {
  return [...new Set(text.split(/[\r\n,，、;；\t]+/u)
    .map(v => v.trim().replace(/^"(.*)"$/, '$1').trim()).filter(Boolean))];
}

export function validate({title,people,prizes}) {
  if (!title || title.length > 24) throw Error('请填写不超过 24 个字的活动标题');
  if (!people.length || people.length > MAX_PEOPLE) throw Error('请填写 1 至 20000 位参与者');
  if (people.some(n => n.length > 60)) throw Error('每个名字或编号最多 60 个字符，请检查换行');
  if (!prizes.length || prizes.length > MAX_PRIZES) throw Error('请设置 1 至 30 个奖项');
  if (prizes.some(p => !p.name || p.name.length > 16)) throw Error('每个奖项需要填写 1 至 16 个字的名称');
  if (new Set(prizes.map(p => p.name)).size !== prizes.length) throw Error('奖项名称不能重复');
  if (prizes.some(p => !Number.isInteger(p.count) || p.count < 1 || p.count > MAX_WINNERS))
    throw Error('每轮抽取人数应为 1 至 100 的整数');
}

export function eligible({people,rounds}) {
  const won = new Set(rounds.flatMap(r => r.winners));
  return people.filter(n => !won.has(n));
}

// Rejection sampling keeps every possible index equally likely.
function randomBelow(n) {
  const x = new Uint32Array(1);
  const limit = Math.floor(2 ** 32 / n) * n;
  do { crypto.getRandomValues(x); } while (x[0] >= limit);
  return x[0] % n;
}

// A partial Fisher–Yates shuffle leaves the participant list unchanged.
export function pick(pool, count) {
  if (!Number.isInteger(count) || count < 1 || count > pool.length)
    throw Error('可抽人数不足，请在抽奖设置中调整每轮人数');
  const list = pool.slice();
  for (let i = 0; i < count; i++) {
    const j = i + randomBelow(list.length - i);
    [list[i],list[j]] = [list[j],list[i]];
  }
  return list.slice(0,count);
}

export function exportCSV(rounds) {
  function quote(value) {
    const plain = String(value);
    const safe = /^[=+@\-\t\r\n]/.test(plain.trimStart()) ? "'" + plain : plain;
    return '"' + safe.replaceAll('"','""') + '"';
  }
  const rows = [['奖项','中奖人或编号','类型','抽奖时间']];
  for (const round of rounds) {
    for (const winner of round.winners)
      rows.push([round.name, winner, round.extra ? '补抽' : '抽奖', new Date(round.time).toLocaleString('zh-CN',{hour12:false})]);
  }
  return '\uFEFF' + rows.map(row => row.map(quote).join(',')).join('\r\n');
}
