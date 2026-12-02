import { fireEvent, render, screen, within } from "@testing-library/react";
import Course from "./components/Course";

test("the AFMAN assessment requires an answer and a source citation, and reveals feedback on submission", () => {
  render(<Course />);
  fireEvent.click(screen.getByRole("button", { name: /go to slide .*knowledge check/i }));

  const assessment = screen.getByRole("region", { name: "Knowledge check" });
  const questions = within(assessment).getAllByRole("group");
  expect(questions).toHaveLength(15);
  const first = within(questions[0]);
  expect(screen.queryByText(/reference answer/i)).not.toBeInTheDocument();
  fireEvent.click(first.getByRole("radio", { name: /^attachment 2$/i }));
  expect(screen.getByRole("button", { name: /submit assessment/i })).toBeDisabled();

  fireEvent.change(first.getByLabelText(/AFMAN citation/i), { target: { value: "AFMAN 24-604, Attachment 2." } });
  fireEvent.click(screen.getByRole("button", { name: /previous/i }));
  fireEvent.click(screen.getByRole("button", { name: /next/i }));
  expect(first.getByLabelText(/AFMAN citation/i)).toHaveValue("AFMAN 24-604, Attachment 2.");

  for (const question of questions.slice(1)) {
    fireEvent.click(within(question).getAllByRole("radio")[0]);
    fireEvent.change(within(question).getByLabelText(/AFMAN citation/i), { target: { value: "Attachment 1" } });
  }
  fireEvent.click(screen.getByRole("button", { name: /submit assessment/i }));
  expect(first.getByText(/answer and citation correct/i)).toBeInTheDocument();
  expect(screen.getByText(/1 of 15 correct/i)).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: /start a new attempt/i }));
  expect(first.getByLabelText(/AFMAN citation/i)).toHaveValue("");
  expect(first.getByRole("radio", { name: /^attachment 2$/i })).not.toBeChecked();
});

test("the deck offers 75 slides in two days and supports jumping to an attachment exercise", () => {
  render(<Course />);
  const index = screen.getByRole("combobox", { name: "Jump to slide" });
  expect(within(index).getAllByRole("option")).toHaveLength(75);
  expect(within(index).getByRole("group", { name: /day 1/i }).children).toHaveLength(39);
  expect(within(index).getByRole("group", { name: /day 2/i }).children).toHaveLength(36);

  fireEvent.click(screen.getByRole("button", { name: "Day 2" }));
  expect(screen.getByRole("heading", { name: "Day 2 handoff" })).toBeInTheDocument();
  const slide = within(index).getByRole("option", { name: /gas quantities and unit conversions/i });
  fireEvent.change(index, { target: { value: slide.value } });
  const exercise = screen.getByRole("region", { name: "Gas quantities and unit conversions" });
  expect(within(exercise).getByText(/AFMAN reference.*Attachment 26/)).toBeInTheDocument();
  expect(within(exercise).getByText("Check your lookup")).toBeInTheDocument();
});
