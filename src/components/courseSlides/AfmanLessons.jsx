import React from "react";

export default function AfmanLesson({ lesson }) {
  const [title, reference, instruction, exercise, debrief] = lesson;
  return (
    <>
      <h2>{title}</h2>
      <p className="course-lead">{instruction}</p>
      <p className="course-edition">AFMAN reference · {reference}</p>
      <div className="course-practice">
        <h3>Find it in the manual</h3>
        <p>{exercise}</p>
        <details>
          <summary>Check your lookup</summary>
          <p>{debrief}</p>
        </details>
      </div>
    </>
  );
}
