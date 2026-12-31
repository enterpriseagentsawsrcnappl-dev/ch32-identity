import { useState } from 'react';
import { QUESTIONS } from '../../content/quizzes';

/** Multiple-choice check. Each question is checked on its own, and the score counts checked answers. */
export function LearnPage() {
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  const correct = QUESTIONS.filter((q) => checked[q.id] && picked[q.id] === q.answer).length;
  const done = Object.values(checked).filter(Boolean).length;

  function reset() {
    setPicked({});
    setChecked({});
  }

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Quiz</p>
          <h1>Check My Understanding</h1>
          <p className="subtitle">{QUESTIONS.length} questions on this project's code and README. Pick one answer, then check it.</p>
        </div>
        <div className="page-actions">
          <span className="pill pill-info" aria-live="polite">Score {correct} of {done} checked</span>
          <button type="button" className="btn btn-ghost" onClick={reset}>Start again</button>
        </div>
      </header>

      <ol className="quiz">
        {QUESTIONS.map((q, qi) => {
          const isChecked = Boolean(checked[q.id]);
          const choice = picked[q.id];
          const isRight = isChecked && choice === q.answer;
          return (
            <li className="card quiz-item enter" key={q.id} style={{ animationDelay: `${qi * 0.05}s` }}>
              <fieldset disabled={isChecked}>
                <legend><strong>{qi + 1}. {q.question}</strong></legend>
                <div className="options">
                  {q.options.map((opt, oi) => (
                    <label key={opt} className={`option ${isChecked && oi === q.answer ? 'option-right' : ''} ${isChecked && oi === choice && oi !== q.answer ? 'option-wrong' : ''}`}>
                      <input
                        type="radio"
                        name={q.id}
                        value={oi}
                        checked={choice === oi}
                        onChange={() => setPicked((p) => ({ ...p, [q.id]: oi }))}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="row">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={choice === undefined || isChecked}
                  onClick={() => setChecked((c) => ({ ...c, [q.id]: true }))}
                >
                  Check answer
                </button>
              </div>
              {isChecked && (
                <p className={`banner ${isRight ? 'banner-good' : 'banner-bad'}`} role="status">
                  <strong>{isRight ? 'Correct.' : 'Not quite.'}</strong> {q.explanation}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
