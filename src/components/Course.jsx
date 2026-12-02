import React, { useCallback, useEffect, useRef, useState } from "react";
import "../Styles/course.css";
import IntroductionSlide from "./courseSlides/IntroductionSlide";
import AfmanAssessment from "./courseSlides/AfmanAssessment";
import AfmanLesson from "./courseSlides/AfmanLessons";
import { dayOne, dayTwo } from "./courseSlides/afmanDeck";
import { afmanEdition, afmanManualUrl } from "../regulations/afman";

const DAYS = [
  {
    title: "Day 1 · Foundation and item lookup",
    slides: [
      { title: "Start here", Component: IntroductionSlide },
      ...dayOne.map((lesson) => ({ title: lesson[0], lesson })),
    ],
  },
  {
    title: "Day 2 · Increment review and assessment",
    slides: [
      ...dayTwo.map((lesson) => ({ title: lesson[0], lesson })),
      { title: "Knowledge check", Component: AfmanAssessment },
    ],
  },
];
const DAY_TWO_START = DAYS[0].slides.length;
const SLIDES = DAYS.flatMap((day) => day.slides);

const Course = () => {
  const [current, setCurrent] = useState(0);
  const activeSection = useRef(null);
  const previousSection = useRef(current);
  const last = SLIDES.length - 1;

  const goTo = useCallback(
    (index) => setCurrent(Math.min(Math.max(index, 0), last)),
    [last]
  );

  // Arrow keys move between slides (ignored while typing in an input).
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.("input, select, textarea, button, summary, a, [contenteditable]")) return;
      if (e.key === "ArrowRight") goTo(current + 1);
      if (e.key === "ArrowLeft") goTo(current - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, goTo]);

  useEffect(() => {
    if (previousSection.current !== current) activeSection.current?.focus();
    previousSection.current = current;
  }, [current]);

  return (
    <div className="course">
      <header className="course-header">
        <div>
          <h1>Welcome to the Hazmat Specialist Course</h1>
          <p>Air Force technical specialist trainees and increment monitors</p>
        </div>
        <a className="course-manual" href={afmanManualUrl} target="_blank" rel="noreferrer">Open official AFMAN PDF ↗</a>
      </header>
      <p className="course-edition">Exercise references checked against the {afmanEdition} edition.</p>

      <nav className="course-sections" aria-label="Course navigation">
        <button type="button" onClick={() => goTo(0)} aria-current={current < DAY_TWO_START ? "step" : undefined}>Day 1</button>
        <button type="button" onClick={() => goTo(DAY_TWO_START)} aria-current={current >= DAY_TWO_START ? "step" : undefined}>Day 2</button>
        <label className="course-jump">
          Jump to slide
          <select value={current} onChange={(event) => goTo(Number(event.target.value))}>
            {DAYS.map((day, dayIndex) => (
              <optgroup key={day.title} label={day.title}>
                {day.slides.map(({ title }, index) => {
                  const slide = dayIndex === 0 ? index : DAY_TWO_START + index;
                  return <option key={title} value={slide}>{slide + 1}. {title}</option>;
                })}
              </optgroup>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => goTo(last)} aria-label={`Go to slide ${last + 1}: Knowledge check`}>Knowledge check</button>
      </nav>

      {SLIDES.map(({ title, Component, lesson }, index) => (
        (index === current || Component === AfmanAssessment) && (
          <section
            className="slide"
            key={title}
            hidden={index !== current}
            aria-label={title}
            ref={index === current ? activeSection : null}
            tabIndex={-1}
          >
            {Component ? <Component /> : <AfmanLesson lesson={lesson} />}
          </section>
        )
      ))}

      <div className="slide-nav">
        <button type="button" onClick={() => goTo(current - 1)} disabled={current === 0}>← Previous</button>
        <span>{current + 1} / {SLIDES.length}</span>
        <button type="button" onClick={() => goTo(current + 1)} disabled={current === last}>Next →</button>
      </div>
    </div>
  );
};

export default Course;
