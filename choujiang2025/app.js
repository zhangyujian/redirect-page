import { defaults, parseNames, numbers, eligible, pick, validate, exportCSV, MAX_PRIZES } from './lottery.js';

const $ = id => document.getElementById(id);
const demo = new URLSearchParams(location.search).get('demo') === '1';
const key = 'annual-party-draw:v1' + (demo ? ':demo' : '');
const originalNumbers = numbers(100).join('\n');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let noticeTimer, rolling, audio, sound = false, storage, previous;
let state = defaults();

function notify(text) {
  clearTimeout(noticeTimer);
  $('toast').textContent = text;
  $('toast').hidden = false;
  noticeTimer = setTimeout(() => { $('toast').hidden = true; }, 3800);
}

function load() {
  previous = storage.getItem(key);
  const data = previous ? JSON.parse(previous) : defaults();
  validate(data);
  if (!data.prizes.some(p => p.name === data.selected) || !Array.isArray(data.rounds) ||
      data.rounds.some(r => !r || !Array.isArray(r.winners) || !r.winners.length)) throw Error();
  state = data;
}

try {
  storage = demo ? sessionStorage : localStorage;
  load();
} catch {
  storage = null;
  notify('无法读取本地记录，本次结果只保留到页面关闭，请及时导出。');
}

function sync() {
  if (!storage) return true;
  try {
    if (storage.getItem(key) === previous) return true;
    load();
    cancelAnimation();
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    render();
    notify('另一个页面更新了记录，已同步最新结果。请在一个页面操作。');
    return false;
  } catch {
    storage = null;
    notify('浏览器存储不可用，请及时导出结果。');
    return true;
  }
}

function save() {
  if (!storage) return;
  try {
    const json = JSON.stringify(state);
    storage.setItem(key,json);
    previous = json;
  } catch {
    storage = null;
    notify('浏览器未能保存记录，请在关闭网页前导出名单。');
  }
}

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function showHistory() {
  const box = $('history');
  box.replaceChildren();
  if (state.rounds.length) {
    const fragment = document.createDocumentFragment();
    for (let i = state.rounds.length-1; i >= 0; i--) {
      const {name,winners,extra} = state.rounds[i];
      const row = node('div', null, 'round');
      row.append(node('h3', name + (extra ? ' · 补抽' : '') + '  ·  ' + winners.length + ' 人'),node('p',winners.join('　')));
      fragment.append(row);
    }
    box.append(fragment);
  }
  box.scrollTop = 0;
  $('export').disabled = $('clear').disabled = state.rounds.length === 0;
}

function display(names) {
  const area = $('drawn');
  area.hidden = !names.length;
  area.className = names.length === 1 ? (names[0].length > 6 ? 'single long' : 'single') : names.length > 9 ? 'many' : '';
  area.replaceChildren(...names.map(n => node('span',n)));
}

function selectedPrize() {
  return state.prizes.find(p => p.name === state.selected);
}

function drawLabel(text) {
  const label = $('draw').querySelector('span');
  label.classList.toggle('sr',text === '开始转动');
  label.textContent = text;
}

function render(result, showPrize=false) {
  const prize = selectedPrize();
  const remaining = eligible(state).length;
  const numWinners = state.rounds.reduce((n,r) => n+r.winners.length,0);
  const standardTitle = state.title === '鹏源年会抽奖';
  document.title = standardTitle ? '鹏源集团年会抽奖' : state.title;
  $('event').textContent = state.title;
  $('event').classList.toggle('sr',standardTitle);
  $('event').classList.toggle('long',state.title.length > 8);
  $('scene').hidden = !result && !showPrize && remaining > 0;
  $('scene').classList.toggle('win',!!result);
  $('prizeTitle').textContent = prize.name + (result?.extra ? ' · 补抽' : '');
  drawLabel(remaining ? '开始转动' : '已抽完');
  $('draw').disabled = $('extra').disabled = !remaining;
  $('prize').disabled = $('setup').disabled = false;
  const usingNumbers = state.people.length === 100 && state.people.join('\n') === originalNumbers;
  $('summary').textContent = result ? '恭喜以上 ' + result.winners.length + ' 位中奖' :
    !remaining ? '所有人都已中奖' : '本轮抽取 ' + prize.count + ' 人';
  $('stats').textContent = (demo ? '试用模式 · ' : '') + (usingNumbers ? '默认编号 001–100' : '名单 ' + state.people.length + ' 人') +
    '　待抽 ' + remaining + ' 人　已中奖 ' + numWinners + ' 人';
  display(result?.winners || []);
  showHistory();
}

function openMenu() {
  if (rolling || !sync()) return;
  const options = $('options');
  options.replaceChildren();
  for (const prize of state.prizes) {
    const btn = node('button',prize.name);
    btn.type = 'button';
    btn.setAttribute('aria-pressed',String(prize.name === state.selected));
    btn.append(node('span','每轮 ' + prize.count + ' 人'));
    btn.onclick = () => {
      if (!sync()) return;
      state.selected = prize.name;
      save();
      $('menu').close();
      render(null,true);
      $('draw').focus({preventScroll:true});
    };
    options.append(btn);
  }
  $('menu').showModal();
}

function tone(freq, duration, delay=0) {
  if (!sound || !audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  const time = audio.currentTime + delay;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(.055,time);
  gain.gain.exponentialRampToValueAtTime(.0001,time+duration);
  osc.connect(gain).connect(audio.destination);
  osc.start(time);
  osc.stop(time+duration);
}

function cancelAnimation() {
  if (rolling) clearInterval(rolling.timer);
  rolling = null;
}

function start(extra) {
  if (rolling || !sync()) return;
  const list = eligible(state);
  const count = extra ? 1 : selectedPrize().count;
  if (!list.length) return notify('所有人都已中奖');
  if (list.length < count) return notify('还剩 ' + list.length + ' 人，请先在抽奖设置中减少每轮人数。');
  if (extra && $('extra').disabled) return;
  $('setup').disabled = $('prize').disabled = $('extra').disabled = $('clear').disabled = $('export').disabled = true;
  $('scene').classList.remove('win');
  $('scene').hidden = false;
  $('prizeTitle').textContent = state.selected + (extra ? ' · 补抽' : '');
  $('summary').textContent = '正在抽取 ' + count + ' 人';
  drawLabel('停止转动');
  $('draw').focus({preventScroll:true});
  $('announce').textContent = '已开始抽奖';
  function animate() {
    display(pick(list, count));
    tone(620,.065);
  }
  rolling = {list,count,extra,timer:setInterval(animate, reducedMotion.matches ? 450 : 95)};
  animate();
}

function stop() {
  if (!rolling || !sync()) return;
  const {list,count,extra} = rolling;
  cancelAnimation();
  const result = {name:state.selected,extra,winners:pick(list,count),time:Date.now()};
  state.rounds.push(result);
  save();
  render(result);
  $('announce').textContent = result.name + '中奖名单，' + result.winners.join('，');
  [523,659,784,1046].forEach((f,i) => tone(f,.45,i*.11));
}

function toggle() { rolling ? stop() : start(false); }
$('draw').onclick = toggle;
$('extra').onclick = () => start(true);
$('prize').onclick = openMenu;
document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code === 'Space' && (e.target === document.body || e.target === $('draw') || e.target === $('extra') || e.target === $('prize'))) {
    e.preventDefault();
    if (!e.repeat && !$('draw').disabled) toggle();
  } else if (e.key === 'Escape' && rolling) {
    cancelAnimation();
    render();
    notify('本轮已取消');
  }
});
window.addEventListener('storage', e => { if (e.key === key || e.key === null) sync(); });
window.addEventListener('pageshow', sync);
$('sound').onclick = () => {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume().catch(() => notify('浏览器未允许播放声音'));
    sound = !sound;
    $('sound').setAttribute('aria-pressed',String(sound));
    $('sound').querySelector('span').textContent = sound ? '音效开' : '音效关';
    tone(880,.2);
  } catch { notify('此浏览器不支持音效'); }
};
$('fullscreen').hidden = !document.fullscreenEnabled;
$('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { notify('浏览器未允许全屏'); }
};
document.addEventListener('fullscreenchange', () => {
  $('fullscreen').querySelector('span').textContent = document.fullscreenElement ? '退出全屏' : '全屏';
});

function updateCount() {
  $('count').textContent = parseNames($('names').value).length + ' 人';
}
function addPrize({name='', count=1}={}) {
  if ($('prizes').children.length >= MAX_PRIZES) {
    $('error').textContent = '最多可设置 30 个奖项';
    return;
  }
  const row = node('div',null,'prize-row');
  const label = Object.assign(node('input'), {type:'text',value:name,placeholder:'奖项名',maxLength:16,required:true});
  label.setAttribute('aria-label','奖项名称');
  const size = Object.assign(node('input'), {type:'number',min:1,max:100,step:1,value:count,required:true});
  size.setAttribute('aria-label','每轮抽取人数');
  const remove = Object.assign(node('button','删除'), {type:'button'});
  remove.onclick = () => {
    if ($('prizes').children.length === 1) $('error').textContent = '请至少保留一个奖项';
    else { row.remove(); $('error').textContent = ''; }
  };
  row.append(label,size,remove);
  $('prizes').append(row);
  return label;
}
function settings() {
  if (rolling || !sync()) return;
  $('menu').close();
  $('titleInput').value = state.title;
  $('names').value = state.people.join('\n');
  $('numberCount').value = state.people.length;
  $('error').textContent = '';
  $('prizes').replaceChildren();
  state.prizes.forEach(addPrize);
  updateCount();
  $('config').showModal();
}
$('setup').onclick = settings;
$('addPrize').onclick = () => addPrize()?.focus();
$('names').oninput = updateCount;
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  $('file').value = '';
  try {
    if (file.size > 4000000 || !/\.(txt|csv)$/i.test(file.name)) throw Error('请选择小于 4 MB 的 TXT 或 CSV 单列文件');
    const data = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    const people = parseNames(data);
    if (!people.length) throw Error('文件中没有参与者');
    $('names').value = people.join('\n');
    $('numberCount').value = people.length;
    $('error').textContent = '';
    updateCount();
  } catch (e) {
    $('error').textContent = e instanceof TypeError ? '请将文件另存为 UTF-8 编码后再导入' : e.message;
  }
};
$('generate').onclick = () => {
  try {
    $('names').value = numbers($('numberCount').valueAsNumber).join('\n');
    $('error').textContent = '';
    updateCount();
  } catch (e) { $('error').textContent = e.message; }
};
$('settingsForm').onsubmit = e => {
  e.preventDefault();
  if (!sync()) return;
  const title = $('titleInput').value.trim();
  const people = parseNames($('names').value);
  const prizes = Array.from($('prizes').children, row => ({
    name:row.children[0].value.trim(),count:row.children[1].valueAsNumber
  }));
  try { validate({title,people,prizes}); }
  catch (err) { $('error').textContent = err.message; return; }
  const selected = prizes.some(p => p.name === state.selected) ? state.selected : prizes[0].name;
  state = {...state,title,people,prizes,selected};
  save();
  $('config').close();
  render(null,true);
  $('draw').focus({preventScroll:true});
};
document.querySelectorAll('[data-close]').forEach(b => {
  b.onclick = () => b.closest('dialog').close();
});
$('clear').onclick = () => {
  if (!rolling && sync() && state.rounds.length) $('confirmClear').showModal();
};
$('reset').onclick = () => {
  if (rolling || !sync()) return;
  state.rounds = [];
  save();
  $('confirmClear').close();
  render();
};
$('export').onclick = () => {
  if (!sync() || !state.rounds.length) return;
  const url = URL.createObjectURL(new Blob([exportCSV(state.rounds)],{type:'text/csv;charset=utf-8'}));
  const link = node('a');
  link.href = url;
  link.download = '中奖名单-' + Date.now() + '.csv';
  $('menu').append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url),10000);
};
render();
