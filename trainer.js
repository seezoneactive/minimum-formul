'use strict';
const byId = id => document.getElementById(id);
const bind = (id, handler) => byId(id).addEventListener('click', handler);
const write = (id, value) => { byId(id).textContent = value; };
const source = question => 'data:image/png;base64,' + question.png;
const volume = byId('volume');
let audio;
let previous = 25;
let level = 25;
try {
  const saved = localStorage.getItem('formula.volume');
  if (saved !== null && Number(saved) >= 0 && Number(saved) <= 100) level = Number(saved);
} catch {}
function setVolume(value) {
  level = value;
  if (level) previous = level;
  volume.value = level;
  write('percent', level + '%');
  write('sound', level ? '♪ Звук ' + level + '%' : 'Без звука');
  write('mute', level ? 'Выключить' : 'Включить');
  byId('listen').disabled = !level;
  try { localStorage.setItem('formula.volume', String(level)); } catch {}
}
function enableAudio() {
  if (!level) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch {}
}
function play(correct) {
  enableAudio();
  if (!level || !audio) return;
  const notes = correct ? [523.25, 659.25] : [392, 329.63];
  notes.forEach((hz, index) => {
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    const time = audio.currentTime + index * 0.12;
    tone.type = 'sine';
    tone.frequency.value = hz;
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level * 0.0011, time + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.00001, time + 0.46);
    tone.connect(gain).connect(audio.destination);
    tone.start(time);
    tone.stop(time + 0.48);
    tone.onended = () => {tone.disconnect(); gain.disconnect();};
  });
}
setVolume(level);
bind('sound', () => byId('audioSettings').showModal());
volume.oninput = () => setVolume(Number(volume.value));
volume.onchange = () => play(true);
bind('mute', () => setVolume(level ? 0 : previous));
bind('listen', () => play(true));
bind('done', () => byId('audioSettings').close());
const zoom = byId('zoom');
function magnify(expand) {
  byId('big').style.width = expand ? '200%' : '100%';
  write('enlarge', expand ? 'Уместить' : 'Увеличить ×2');
  byId('scroll').scrollLeft = 0;
}
bind('picture', () => {
  byId('big').src = byId('image').src;
  zoom.showModal();
  magnify(false);
});
bind('enlarge', () => magnify(byId('big').style.width !== '200%'));
bind('closeImage', () => zoom.close());

let mode = 'exam';
let pool, round, records, current, selected, deadline, interval;
function show(screen) {
  for (const id of ['home','quiz','results']) byId(id).hidden = id !== screen;
  window.scrollTo(0,0);
}
function choose(nextMode) {
  mode = nextMode;
  for (const id of ['exam','practice']) byId(id).setAttribute('aria-pressed',String(mode === id));
  write('start', mode === 'exam' ? 'Начать зачет →' : 'Начать тренировку →');
}
bind('exam', () => choose('exam'));
bind('practice', () => choose('practice'));
function shuffle(items) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i+1));
    [copy[i],copy[j]] = [copy[j],copy[i]];
  }
  return copy;
}
function begin(items) {
  enableAudio();
  pool = items;
  round = shuffle(items).slice(0,10);
  records = [];
  show('quiz');
  ask();
}
function tick() {
  if (!current || !deadline) return;
  const left = Math.max(0,Math.ceil((deadline - Date.now())/1000));
  write('clock',left + ' с');
  byId('clock').classList.toggle('low',left <= 10);
  if (!left) respond(null);
}
document.addEventListener('visibilitychange',tick);
function ask() {
  clearInterval(interval);
  selected = -1;
  current = round[records.length];
  const number = records.length + 1;
  write('step','Вопрос ' + number + ' из ' + round.length);
  byId('fill').style.width = (100 * number / round.length) + '%';
  write('prompt', current.title.startsWith('На рисунке') ? 'Что это за вещество?' : current.title);
  byId('image').src = source(current);
  byId('feedback').hidden = byId('next').hidden = true;
  byId('answers').replaceChildren();
  current.options.forEach((text,i) => {
    const button = document.createElement('button');
    button.className = 'answer';
    const number = document.createElement('b');
    number.textContent = i+1;
    button.append(number,document.createTextNode(text));
    button.onclick = () => respond(i);
    byId('answers').append(button);
  });
  deadline = mode === 'exam' ? Date.now()+40000 : 0;
  byId('clock').classList.remove('low');
  if (deadline) {
    tick();
    interval = setInterval(tick,200);
  } else write('clock', 'Без таймера');
  window.scrollTo(0,0);
}
function respond(index) {
  if (!current) return;
  clearInterval(interval);
  const question = current;
  current = null;
  if (deadline && Date.now() >= deadline) index = null;
  if (index === null) {
    zoom.close();
    write('clock','0 с');
  }
  const correct = index === question.key;
  records.push({question,index,correct,elapsed:deadline ? Math.min(40000,40000 + Date.now()-deadline) : 0});
  document.querySelectorAll('.answer').forEach((button,i) => {
    button.disabled = true;
    button.classList.remove('selected');
    if (i === question.key) {
      button.classList.add('correct');
      button.firstChild.textContent = '✓';
    } else if (index === i) {
      button.classList.add('wrong');
      button.firstChild.textContent = '×';
    }
  });
  byId('feedback').className = correct ? 'good' : 'bad';
  const prefix = index === null ? 'Время вышло. ' : '';
  write('feedback',correct ? 'Верно!' : prefix + 'Правильный ответ — ' + question.options[question.key]);
  write('next', records.length === round.length ? 'Показать результат →' : 'Дальше →');
  byId('feedback').hidden = byId('next').hidden = false;
  byId('next').scrollIntoView({block:'nearest'});
  play(correct);
}
function results() {
  const mistakes = records.filter(record => !record.correct);
  const score = round.length - mistakes.length;
  const exam = mode === 'exam';
  write('score',score + ' из ' + round.length);
  write('outcome',exam ? (score >= 9 ? 'Зачет сдан' : 'Зачет не сдан') : 'Тренировка завершена');
  const seconds = Math.round(records.reduce((sum,r) => sum+r.elapsed,0)/1000);
  const expired = records.filter(r=>r.index===null).length;
  write('details', Math.round(100*score/round.length) + '% верных ответов' +
      (exam ? ' · ' + seconds + ' с · Время вышло ' + expired + ' раз' : ''));
  byId('errors').hidden = !mistakes.length;
  byId('errors').onclick = () => {
    choose('practice');
    begin(mistakes.map(r=>r.question));
  };
  const review = byId('review');
  review.replaceChildren();
  if (mistakes.length) {
    const title = document.createElement('h2');
    title.textContent = 'Разбор ошибок';
    review.append(title);
  }
  for (const {question,index} of mistakes) {
    const item = document.createElement('article');
    item.className = 'card';
    const image = new Image();
    image.src = source(question);
    image.alt = 'Формула из задания';
    const answer = document.createElement('p');
    answer.className = 'muted';
    answer.textContent = index === null ? 'Время вышло' : 'Твой ответ — ' + question.options[index];
    const key = document.createElement('p');
    key.textContent = 'Верно — ' + question.options[question.key];
    item.append(image,answer,key);
    review.append(item);
  }
  show('results');
}
bind('next', () => records.length === round.length ? results() : ask());
bind('start', () => begin(questions));
bind('retry', () => begin(pool));
bind('back', () => show('home'));
function confirmExit(restart) {
  const dialog = byId('confirmExit');
  write('confirmTitle', restart ? 'Начать заново?' : 'Вернуться к выбору режима?');
  write('confirm',restart ? 'Начать заново' : 'Выйти');
  byId('confirm').onclick = () => {
    dialog.close();
    clearInterval(interval);
    current = null;
    if (restart) begin(pool);
    else show('home');
  };
  dialog.showModal();
}
bind('again', () => confirmExit(true));
bind('leave', () => confirmExit(false));
bind('cancel', () => byId('confirmExit').close());
document.addEventListener('keydown', event => {
  if (byId('quiz').hidden || document.querySelector('dialog[open]') || event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.repeat && event.key === 'Enter') {event.preventDefault();return;}
  if (event.key === 'Enter') {
    if (event.target.closest('button') && selected < 0 && current) return;
    if (event.target.closest('header, .subtle') && selected < 0) return;
    event.preventDefault();
    if (!current) byId('next').click();
    else respond(selected < 0 ? 0 : selected);
  } else if (current && /^[1-5]$/.test(event.key)) respond(Number(event.key)-1);
  else if (current && ['ArrowDown','ArrowUp'].includes(event.key)) {
    event.preventDefault();
    const down = event.key === 'ArrowDown';
    selected = selected < 0 ? (down ? 0 : 4) : (selected + (down ? 1 : 4))%5;
    document.querySelectorAll('.answer').forEach((button,i) => {
      button.classList.toggle('selected', i===selected);
      if (i===selected) button.focus();
    });
  }
});
