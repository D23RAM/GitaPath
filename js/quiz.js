/** Daily quiz: 5 questions chosen by calendar date from data/quiz-questions.json. */
import './main.js';
import { el, qs, dayNumber } from './utils.js';
import { read, write } from './storage.js';

const PER_QUIZ = 5;
const today = dayNumber();
let questions = [];
let i = 0;
let score = 0;
let answered = false;

/** Same date → same questions; consecutive days rotate through the bank. */
const pickDaily = (bank) => Array.from({ length: PER_QUIZ }, (_, k) => bank[(today * PER_QUIZ + k) % bank.length]);
const saved = () => { const s = read('quiz', {}); return typeof s === 'object' && s ? s : {}; };

function showQuestion() {
  answered = false;
  const q = questions[i];
  const box = qs('#quiz');
  qs('#progress-fill').style.width = `${(i / questions.length) * 100}%`;
  qs('#progress-text').textContent = `Question ${i + 1} of ${questions.length}`;
  const feedback = el('div', { 'aria-live': 'polite' });
  const next = el('button', { class: 'btn maroon', type: 'button', hidden: true, text: i + 1 === questions.length ? 'See results' : 'Next question',
    on: { click: () => { i += 1; if (i < questions.length) showQuestion(); else showResults(); } } });
  const buttons = q.o.map((text, idx) => el('button', { class: 'opt', type: 'button', text, on: { click: () => {
    if (answered) return;
    answered = true;
    const right = idx === q.a;
    if (right) score += 1;
    buttons.forEach((b, k) => { b.disabled = true; if (k === q.a) b.classList.add('right'); else if (k === idx) b.classList.add('wrong'); });
    feedback.replaceChildren(el('p', { class: 'notice', text: `${right ? '✓ Correct.' : '✗ Not quite.'} ${q.e}` }));
    next.hidden = false;
    next.focus();
  } } }));
  box.replaceChildren(el('h2', { id: 'q-text', text: q.q }), el('div', { class: 'opts', role: 'group', 'aria-labelledby': 'q-text' }, buttons), feedback, next);
}

function showResults() {
  const s = saved();
  const best = Math.max(s.best ?? 0, score);
  write('quiz', { best, lastDay: today, lastScore: score });
  qs('#progress-fill').style.width = '100%';
  qs('#progress-text').textContent = 'Complete';
  qs('#quiz').replaceChildren(el('h2', { text: `You scored ${score} / ${questions.length}` }),
    el('p', { text: `Best score: ${best} / ${questions.length}` }),
    el('p', { text: 'A new set of questions arrives tomorrow. You can replay today\'s set any time.' }),
    el('div', { class: 'row' }, el('button', { class: 'btn maroon', type: 'button', text: 'Restart', on: { click: start } }),
      el('a', { class: 'btn outline', href: 'chapters.html', text: 'Read the chapters' })));
}

function start() { i = 0; score = 0; showQuestion(); }

async function init() {
  try {
    const r = await fetch('data/quiz-questions.json');
    if (!r.ok) throw new Error(r.status);
    questions = pickDaily(await r.json());
  } catch {
    return qs('#quiz').replaceChildren(el('p', { class: 'notice', role: 'alert', text: 'The quiz questions could not be loaded. Serve the site over http (not file://) and reload.' }));
  }
  const s = saved();
  qs('#best').textContent = s.best === undefined ? 'No score yet' : `Best: ${s.best} / ${PER_QUIZ}`;
  if (s.lastDay === today) {
    qs('#quiz').replaceChildren(el('p', { text: `You already played today and scored ${s.lastScore} / ${PER_QUIZ}.` }),
      el('button', { class: 'btn maroon', type: 'button', text: 'Play again', on: { click: start } }));
  } else start();
}
init();
