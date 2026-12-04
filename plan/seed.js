'use strict';
// Starting plan for the 2027 cycle. Only 4 Jan 2027 (Circle Registration opens) is a known date;
// every other date is an estimate for the Circle Leader to adjust once the TIC Coach confirms deadlines.
// criterion = Circle Evaluation Form criterion the task produces evidence for (see tic.js).

const EST = 'Estimated date: confirm with the TIC Coach.';

const seedTasks = [
  // Step 1: Form a Circle
  { step: 1, title: 'Recruit 4 Circle Members from Line 12', owner: 'Barry', start: '2026-12-04', due: '2026-12-23', status: 'In progress', criterion: 1 },
  { step: 1, title: 'Attend Circle Leader Training', owner: 'Barry', start: '2026-12-07', due: '2027-01-15', notes: EST },
  { step: 1, title: 'Agree meeting day, time and venue that every member can attend', owner: 'Barry', start: '2027-01-04', due: '2027-01-08', notes: 'Check against the 2027 shift calendars.' },
  { step: 1, title: 'Set up Nextcloud and /plan logins for new members', owner: 'Barry', start: '2026-12-14', due: '2027-01-08' },
  { step: 1, title: 'Write one-line introduction and role for each member', owner: 'Circle', start: '2027-01-04', due: '2027-01-15', criterion: 1, notes: 'Evidence for Introduction: all members introduced, concisely.' },
  { step: 1, title: 'Submit Circle Registration form', owner: 'Barry', start: '2027-01-04', due: '2027-01-15', milestone: 1, criterion: 1, notes: 'Gate submission. Registration opens 4 January 2027; deadline ' + EST },
  { step: 1, title: 'Review activity plan with TIC Coach', owner: 'Barry', start: '2027-01-11', due: '2027-01-22', notes: 'Circle Leader Guide: formulate an activity plan and review it with the TIC Coach.' },

  // Step 2: Look for Improvement Themes
  { step: 2, title: 'Engineers\' sign-off on drop box idea', owner: 'Barry', start: '2026-12-04', due: '2027-01-15', criterion: 2, notes: 'Submitted 4 Dec 2026. Do not progress the idea without engineering sign-off.' },
  { step: 2, title: 'Brainstorm a range of improvement themes (at least 5)', owner: 'Circle', start: '2027-01-18', due: '2027-01-29', criterion: 2, notes: 'Judges check that a range of themes was considered.' },
  { step: 2, title: 'Collect quick data on each candidate theme', owner: 'Circle', start: '2027-01-25', due: '2027-02-05', criterion: 2 },

  // Step 3: Select a Theme
  { step: 3, title: 'Score themes with a Selection Matrix', owner: 'Circle', start: '2027-02-08', due: '2027-02-12', criterion: 2, notes: 'Evidence the choice was logical.' },
  { step: 3, title: 'Write the theme objective statement', owner: 'Circle', start: '2027-02-15', due: '2027-02-19', criterion: 2 },
  { step: 3, title: 'Submit Theme Registration form', owner: 'Barry', start: '2027-02-26', due: '2027-02-26', milestone: 1, criterion: 2, notes: 'Gate submission. ' + EST },

  // Step 4: Understand the Current Baseline Condition
  { step: 4, title: 'Define the problem with 5W2H', owner: 'Circle', start: '2027-03-01', due: '2027-03-05', criterion: 3 },
  { step: 4, title: 'Collect baseline data (metric units, at least 4 weeks)', owner: 'Circle', start: '2027-03-01', due: '2027-03-26', criterion: 3 },
  { step: 4, title: 'Chart the baseline and pinpoint the opportunity', owner: 'Circle', start: '2027-03-22', due: '2027-03-31', criterion: 3 },

  // Step 5: Set Vision and Targets
  { step: 5, title: 'Agree vision and SMART targets', owner: 'Circle', start: '2027-04-05', due: '2027-04-16', criterion: 3 },

  // Step 6: Gap Analysis
  { step: 6, title: 'Fishbone (cause and effect) workshop', owner: 'Circle', start: '2027-04-19', due: '2027-04-30', criterion: 4 },
  { step: 6, title: 'Why Analysis on top causes', owner: 'Circle', start: '2027-04-26', due: '2027-05-07', criterion: 4 },
  { step: 6, title: 'Verify root cause with data', owner: 'Circle', start: '2027-05-03', due: '2027-05-14', criterion: 4, notes: 'Heaviest analysis weighting (4): show the root cause clearly.' },

  // Step 7: Create an Action Plan (Identify, Deploy, Check)
  { step: 7, title: 'Generate and compare improvement ideas', owner: 'Circle', start: '2027-05-17', due: '2027-05-28', criterion: 5 },
  { step: 7, title: 'Select best idea and build the implementation Gantt', owner: 'Circle', start: '2027-05-31', due: '2027-06-04', criterion: 5 },
  { step: 7, title: 'Submit Proposed Improvement form', owner: 'Barry', start: '2027-06-04', due: '2027-06-04', milestone: 1, criterion: 5, notes: 'Gate submission. ' + EST },
  { step: 7, title: 'Implement with PDCA, logging problems and fixes', owner: 'Circle', start: '2027-06-07', due: '2027-07-16', criterion: 6, notes: 'Implementation carries weighting 5. Record which member did each part, with photos.' },
  { step: 7, title: 'Measure results against SMART targets and quantify benefits', owner: 'Circle', start: '2027-07-12', due: '2027-07-30', criterion: 7 },

  // Step 8: Sustain Improvement and Results
  { step: 8, title: 'Update standard work, checks and training', owner: 'Circle', start: '2027-08-02', due: '2027-08-13', criterion: 8 },
  { step: 8, title: 'Identify next steps and other areas to apply it', owner: 'Circle', start: '2027-08-09', due: '2027-08-20', criterion: 8 },

  // Step 9: Reassess Circle
  { step: 9, title: 'Each member writes personal development and contribution', owner: 'Circle', start: '2027-08-23', due: '2027-08-27', criterion: 9 },
  { step: 9, title: 'Lessons learnt and problems encountered', owner: 'Circle', start: '2027-08-23', due: '2027-08-27', criterion: 10 },

  // Step 10: Present
  { step: 10, title: 'Build JLR Corporate 16:9 deck and 12-minute script', owner: 'Circle', start: '2027-08-30', due: '2027-09-10', criterion: 9, notes: 'Give every member a section. Follow Presentation Tips 1 to 10.' },
  { step: 10, title: 'Rehearse with the 12-minute TIC Timer and practise Q&A', owner: 'Circle', start: '2027-09-06', due: '2027-09-17', criterion: 9, notes: 'Every member answers at least one practice question.' },
  { step: 10, title: 'Present at convention', owner: 'Circle', start: '2027-09-24', due: '2027-09-24', milestone: 1, criterion: 10, notes: EST + ' Global final in Hungary: date to be announced.' },
];

module.exports = { seedTasks };
