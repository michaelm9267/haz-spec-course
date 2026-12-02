export const questions = [
  {
    prompt: "You have an increment with several hazardous items and need a roadmap for preparing them. Which attachment provides the step-by-step preparation guide?",
    choices: ["Attachment 1", "Attachment 2", "Attachment 4", "Attachment 29"],
    answer: 1, citation: "Attachment 2", alsoAccept: ["A2.1"],
    explanation: "Use the preparation flow in A2.1 to locate the applicable steps and the attachments behind them.",
  },
  {
    prompt: "A trainee has finished this course and asks what the AFMAN requires for a technical specialist to be designated to certify the unit’s shipments. How is the designation made?",
    choices: ["By the commander in writing", "By the increment monitor verbally", "By passing this practice assessment", "By entering the trainee’s name on a declaration"],
    answer: 0, citation: "A25.3.2.1",
    explanation: "The commander designates the technical specialist in writing. Read the surrounding training and certification requirements before treating a designation as sufficient.",
  },
  {
    prompt: "The cargo list identifies UN1013. What proper shipping name and hazard division appear together in the AFMAN item table?",
    choices: ["Carbon dioxide, solid · 9", "Carbon dioxide, refrigerated liquid · 2.2", "Carbon dioxide · 2.2", "Carbon dioxide and oxygen mixture, compressed · 2.2"],
    answer: 2, citation: "Table A4.1",
    explanation: "The row for UN1013 lists CARBON DIOXIDE and Division 2.2. Read across that same row for its special provision and packaging references.",
  },
  {
    prompt: "The same manifest lists UN1760, Packing Group II. Which passenger eligibility code is on the Packing Group II line?",
    choices: ["P3", "P5", "P1", "P4"],
    answer: 3, citation: "Table A4.1",
    explanation: "UN1760 has several packing-group lines. The PG II line shows P4. The adjacent PG I and PG III lines have different codes.",
  },
  {
    prompt: "A star appears in Column 1 next to the proper shipping name. What must you look for in the shipping description?",
    choices: ["An exemption number", "A technical name associated with the proper shipping name", "A different packing group", "A passenger waiver number"],
    answer: 1, citation: "A4.5.1.2",
    explanation: "The star calls for a technical name in association with the proper shipping name.",
  },
  {
    prompt: "You found P5 on a material’s line. What does that code say about passenger eligibility?",
    choices: ["Cargo aircraft only", "Dedicated airlift only", "Passenger movement requires a waiver in every case", "Passenger and cargo aircraft without passenger restriction under that provision"],
    answer: 3, citation: "Table A4.2",
    explanation: "Table A4.2 decodes P5. The code addresses passenger eligibility. Check the rest of the applicable entry and shipment requirements separately.",
  },
  {
    prompt: "A teammate needs the reportable quantity for a named hazardous substance. Which table should they open?",
    choices: ["Table A4.3", "Table A4.2", "Table A18.1", "Table A19.2"],
    answer: 0, citation: "Table A4.3",
    explanation: "Table A4.3 lists hazardous substances and reportable quantities. A4.4 explains how to use the listing.",
  },
  {
    prompt: "For liquefied compressed CO₂ cylinders listed as UN1013, Column 8 gives several references. Which of those paragraphs is titled Liquefied Compressed Gases?",
    choices: ["A6.5", "A6.3", "A6.4", "A7.2"],
    answer: 2, citation: "A6.4",
    explanation: "Open the paragraphs listed in Column 8 and match the heading to the scenario. A6.4 is Liquefied Compressed Gases.",
  },
  {
    prompt: "Ready-to-ship cylinders are consolidated in a closed wooden overpack. What word does the overpack marking paragraph require on the outer container?",
    choices: ["COMBINATION", "OVERPACK", "AIR ELIGIBLE", "UNITIZED LOAD"],
    answer: 1, citation: "A14.3.7",
    explanation: "A14.3.7 requires the word OVERPACK. It also describes which individual-container markings to repeat on the outside.",
  },
  {
    prompt: "You are locating certification instructions. What does Key 5 of the Shipper’s Declaration call for?",
    choices: ["The air waybill number", "The emergency telephone number", "The 17-character transportation control number", "The proper shipping name"],
    answer: 2, citation: "Table A17.1 Key 5", alsoAccept: ["Key 5 of Table A17.1", "Key 5 Table A17.1"],
    explanation: "Key 5, Shipper’s Reference Number, calls for the transportation control number (TCN).",
  },
  {
    prompt: "A material has a primary and a subsidiary hazard. Which hazard does the basic segregation instruction tell you to use when consulting Table A18.1?",
    choices: ["The subsidiary hazard only", "Whichever hazard has the lower number", "Both hazards without exception", "The primary hazard class or division"],
    answer: 3, citation: "A18.2.1",
    explanation: "A18.2.1 directs you to use the primary class or division for Table A18.1. Continue to the table notes before drawing a conclusion.",
  },
  {
    prompt: "A teammate opens the excepted-quantity table to look up a limited-quantity inner packaging limit. Which table is headed Limited Quantity Limits?",
    choices: ["Table A19.2", "Table A19.1", "Table A4.3", "Table A18.1"],
    answer: 0, citation: "Table A19.2",
    explanation: "A19.3 covers limited quantities and points to Table A19.2. A19.2 and Table A19.1 cover excepted quantities.",
  },
  {
    prompt: "The movement is on contract or commercial airlift. What does Chapter 3 say about its applicability to that movement?",
    choices: ["It applies whenever the unit calls the movement tactical", "It does not apply. The paragraph points to Attachment 23", "It applies if the cargo is on a single TCN", "It applies when the load is cargo aircraft only"],
    answer: 1, citation: "3.3.8",
    explanation: "Paragraph 3.3.8 excludes contract or commercial airlift from Chapter 3 and directs readers to Attachment 23.",
  },
  {
    prompt: "You are checking a combination package against the inspection areas of emphasis. Which closure detail is specifically listed for the inner receptacle?",
    choices: ["A stamped cylinder service pressure", "An address on each inner receptacle", "The inner receptacle’s secondary closure", "A tamper seal on the aircraft door"],
    answer: 2, citation: "A28.2.1.2.3",
    explanation: "The combination-packaging inspection list includes inner receptacle secondary closure.",
  },
  {
    prompt: "The increment’s hazmat list gives the total quantity, but the briefing agency also needs to tell the aircraft commander where it was loaded. What location information does the AFMAN call for?",
    choices: ["The shipper’s installation", "The destination warehouse", "The place where the declaration was signed", "The location of the hazardous item in the aircraft"],
    answer: 3, citation: "A21.2.3",
    explanation: "A21.2.3 identifies the hazardous item’s location in the aircraft as required briefing information.",
  },
];

function normalizeCitation(value) {
  return value.toUpperCase()
    .replace(/\bATT(?:ACHMENT)?\.?\s*/g, "ATTACHMENT ")
    .replace(/\b(?:TABLE|PARAGRAPH|PARA)\b/g, "")
    .replace(/[^A-Z0-9.]+/g, " ")
    .replace(/\.(?!\d)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function checkCitation(response, expected) {
  return ` ${normalizeCitation(response)} `.includes(` ${normalizeCitation(expected)} `);
}
