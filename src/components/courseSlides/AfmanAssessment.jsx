import React, { useRef, useState } from "react";
import { checkCitation, questions } from "./afmanExercises";

const PASSING_SCORE = 12;

export default function AfmanAssessment() {
  const [responses, setResponses] = useState({});
  const [result, setResult] = useState(null);
  const heading = useRef(null);
  const attempted = questions.filter((_, i) =>
    responses[i]?.choice !== undefined && responses[i]?.citation?.trim()
  ).length;

  function update(index, field, value) {
    setResponses((previous) => ({
      ...previous,
      [index]: { ...previous[index], [field]: value },
    }));
  }

  function submit(event) {
    event.preventDefault();
    if (attempted !== questions.length || result) return;
    const details = questions.map((question, index) => ({
      choice: responses[index].choice === question.answer,
      citation: [question.citation, ...(question.alsoAccept || [])]
        .some((reference) => checkCitation(responses[index].citation, reference)),
    }));
    setResult({ details, score: details.filter(({ choice, citation }) => choice && citation).length });
  }

  return (
    <>
      <h2 ref={heading} tabIndex={-1}>Open-manual knowledge check</h2>
      <p>Use the AFMAN to answer each question. Select an answer and enter the supporting table, paragraph, or attachment. Enter the reference as printed in the manual, such as A3.1.9. Include the key number when the question asks about a form. Each question earns one point when both parts are correct.</p>
      <p>Passing target: {PASSING_SCORE} of {questions.length} (80%).</p>
      <form onSubmit={submit} className="course-assessment">
        {questions.map((question, index) => {
          const response = responses[index] || {};
          const feedback = result?.details[index];
          return (
            <fieldset key={question.prompt} className="course-question">
              <legend>{index + 1}. {question.prompt}</legend>
              {question.choices.map((choice, option) => (
                <label className="course-choice" key={choice}>
                  <input
                    type="radio"
                    name={`afman-question-${index}`}
                    checked={response.choice === option}
                    disabled={Boolean(result)}
                    onChange={() => update(index, "choice", option)}
                  />
                  {choice}
                </label>
              ))}
              <label className="course-citation">
                AFMAN citation
                <input
                  value={response.citation || ""}
                  disabled={Boolean(result)}
                  onChange={(event) => update(index, "citation", event.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              {feedback && (
                <div className="course-feedback">
                  <strong>{feedback.choice && feedback.citation ? "Answer and citation correct." :
                    feedback.choice ? "Answer correct. Review the citation." :
                    feedback.citation ? "Citation correct. Review the answer." : "Review the answer and citation."}</strong>
                  <p>Reference answer: {question.choices[question.answer]} ({question.citation}).</p>
                  <p>{question.explanation}</p>
                </div>
              )}
            </fieldset>
          );
        })}
        {result ? (
          <div className="course-submit">
            <p role="status"><strong>{result.score} of {questions.length} correct.</strong>{" "}
              {result.score >= PASSING_SCORE ? "You met the practice target." : "Review the cited sources before trying again."}</p>
            <button type="button" onClick={() => {
              setResponses({});
              setResult(null);
              heading.current?.focus();
            }}>Start a new attempt</button>
          </div>
        ) : (
          <div className="course-submit">
            <span>{attempted} of {questions.length} answered with a citation</span>
            <button type="submit" disabled={attempted !== questions.length}>Submit assessment</button>
          </div>
        )}
      </form>
    </>
  );
}
