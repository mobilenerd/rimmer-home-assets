'use strict';
// The 10 TIC steps (TIC 10 Step Process Wheels) and the Circle Evaluation Form criteria.
// Score per criterion = points (1 to 5) x weighting. Maximum 135.

const STEPS = [
  { n: 1, name: 'Form a Circle' },
  { n: 2, name: 'Look for Improvement Themes' },
  { n: 3, name: 'Select a Theme' },
  { n: 4, name: 'Understand the Current Baseline Condition' },
  { n: 5, name: 'Set Vision and Targets' },
  { n: 6, name: 'Gap Analysis to Find Opportunities for Improvement' },
  { n: 7, name: 'Create an Action Plan (Identify, Deploy, Check)' },
  { n: 8, name: 'Sustain Improvement and Results' },
  { n: 9, name: 'Reassess Circle' },
  { n: 10, name: 'Present' },
];

const CRITERIA = [
  { id: 1, name: 'Introduction', steps: [1], weight: 1, questions: [
    'Were all Circle Members introduced?', 'Was the introduction concise?'] },
  { id: 2, name: 'Selection and Explanation of the Chosen Theme', steps: [2, 3], weight: 2, questions: [
    'Did the Circle consider a range of Themes?', 'Was the reason for choosing their Theme logical?',
    'Was the Theme objective clearly defined?'] },
  { id: 3, name: 'Baseline Condition and Vision / Targets', steps: [4, 5], weight: 3, questions: [
    'Was suitable data and appropriate tools used to evaluate the baseline condition?',
    'Did the data clearly pinpoint the opportunity for improvement?', 'Was the Vision / Targets clear and SMART?'] },
  { id: 4, name: 'Gap Analysis', steps: [6], weight: 4, questions: [
    'Were the appropriate tools used to determine the root cause?', 'Was the root cause clearly identified?'] },
  { id: 5, name: 'Improvement Idea and Planning', steps: [7], weight: 3, questions: [
    'Was the suitability of possible improvement ideas explored?',
    'Was the proposed improvement idea identified as the best option?',
    'Was there a clear plan established to implement the improvement?'] },
  { id: 6, name: 'Implementation', steps: [7], weight: 5, questions: [
    'Was a PDCA approach used during implementation?',
    'Were any problems with the implementation explained and resolved?',
    'Were the Circle Members personally instrumental in implementing their Improvement?'] },
  { id: 7, name: 'Results', steps: [7], weight: 2, questions: [
    'Was data used to evaluate the result of the improvement idea?', 'Was the original Vision / Targets achieved?',
    'Were the benefits clearly identified and quantified?'] },
  { id: 8, name: 'Sustainability', steps: [8], weight: 3, questions: [
    'Was there evidence that suitable process changes had been implemented to sustain the improvement?',
    'Was there consideration of next steps and other areas that could benefit from the activity?'] },
  { id: 9, name: 'Circle Assessment and Teamwork', steps: [9, 10], weight: 3, questions: [
    'Were the personal developments and achievements from the TIC explained?',
    "Was there evidence of each Circle Member's contribution to the Circle?",
    'Did each Circle Member contribute to the presentation and Q&A?'] },
  { id: 10, name: 'Conclusion', steps: [10], weight: 1, questions: [
    'Were any problems encountered clearly identified and learnt from?',
    'Were future activities and next steps identified?'] },
];

module.exports = { STEPS, CRITERIA };
