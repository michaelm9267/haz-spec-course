import React from "react";

export default function IntroductionSlide() {
  return (
    <>
      <h2>Navigate AFMAN 24-604</h2>
      <p className="course-lead">Practice the lookups an Air Force increment monitor uses to review a hazardous materials increment and explain where each requirement comes from.</p>
      <h3>Two-day course plan</h3>
      <ul className="course-steps">
        <li><strong>Day 1, slides 1–39.</strong> Work through Chapters 1–3 and the preparation and item lookup process. Use the contents and subject index, follow Table A4.1 cross-references, and finish with a paired lookup drill.</li>
        <li><strong>Day 2, slides 40–75.</strong> Follow the remaining class attachments and review markings, labels, declarations, compatibility, inspection, and briefing. Finish with the increment capstone and the open-manual assessment.</li>
      </ul>
      <div className="course-practice">
        <h3>How to take this course</h3>
        <p>Keep the official AFMAN open in another tab. On each slide, locate the source and write down your answer before revealing the debrief. During paired exercises, compare the citations you found. The final knowledge check has 15 questions, with a target of 12 correct answers with citations (80%).</p>
        <p>Your score is for practice. Technical specialist designation and training requirements are in Attachment 25.</p>
      </div>
    </>
  );
}
