// Courses a new project can start from. Each is a working draft: the writer replaces the
// text with their own and adds pictures. `size` groups them in the "New project" window.
// Lessons and blocks get their ids in courseService.js.
import {
  accordion, callout, cards, chooseAll, compare, continueButton, diagram, feedback, flashcards, heading, intro, list, matchPairs,
  picture, process, question, reflection, sorting, statement, table, text, typeAnswer, video
} from './templateParts.js';

const lesson = (title, ...blocks) => ({ title, blocks });
const quiz = (title, ...blocks) => ({ title, kind: 'quiz', blocks });
const section = (name, first, ...rest) => [{ ...first, section: name }, ...rest];

const CHECK_THE_MANUAL = 'Check every setting and rule here against the manual for your own machine.';

export const COURSE_TEMPLATES = [
  {
    id: 'machine-induction', name: 'Machine induction', size: 'course',
    about: 'Everything someone needs before they may use a machine alone, with a test at the end.',
    intro: 'What this machine does, how to use it safely, and what to do when something goes wrong.',
    settings: { accent: '#5c72b7', navigation: 'sequential', passingScore: 80, requireQuiz: true },
    lessons: [
      ...section('Before you touch it',
        lesson('Meet the machine',
          intro({ title: 'About this induction', body: 'By the end you can set up, run and shut down the machine on your own.', minutes: 25, points: ['Name the main parts', 'Run a job from start to finish', 'Stop the machine in an emergency'] }),
          picture('wide'),
          heading('What it’s for'),
          text('Say what the machine makes, how big a piece it can take, and which jobs belong on a different machine.'),
          flashcards('', ['Bed', 'Where the work sits'], ['Emergency stop', 'Cuts the power at once'], ['Extraction', 'Pulls away dust and fumes']),
          callout('For the writer', CHECK_THE_MANUAL)),
        lesson('Stay safe',
          statement('If you’re not sure it’s safe, it isn’t yet.', 'statement-lines'),
          compare(['Always', 'green', 'Wear eye protection', 'Tie back long hair', 'Stay with the machine while it runs'], ['Never', 'red', 'Reach in while it moves', 'Wear loose sleeves or lanyards', 'Switch off the extraction']),
          sorting('Ready to start, or not yet?', { Ready: ['Extraction is on', 'Work is held down'], 'Not yet': ['Lid is open', 'Someone is leaning on the machine'] }),
          question('You smell burning. What do you do first?', ['Finish the job quickly', 'Press the emergency stop', 'Look for a mentor'], 2, 'Make it safe first. Then get help.'))),
      ...section('Using it',
        lesson('Run a job',
          video(),
          process(['Switch on', 'Turn on the extraction, then the machine.'], ['Fix the work in place', 'It shouldn’t move when you push it.'], ['Run a test', 'Use a scrap of the same material.'], ['Run the job', 'Stay beside it, with a hand near the stop button.'], ['Shut down', 'Switch off, wait until everything has stopped, then clean up.']),
          continueButton('I’ve been through every step', true),
          heading('Check yourself at the machine'),
          list('check', 'I can find the emergency stop without looking.', 'I know who to ask for help today.', 'I know where the first aid kit is.')),
        lesson('When something goes wrong',
          accordion(['It stops halfway', 'Press the emergency stop, then look for a jam. Don’t restart it until you know the cause.'], ['The result looks rough', 'Check the settings against the table for your material.'], ['You hear a new noise', 'Stop, and tell a mentor before anyone else uses it.']),
          table(['What you notice', 'What to do'], ['Smoke', 'Stop. Keep the lid closed.'], ['A loose part', 'Stop. Leave it, and tell a mentor.'], ['A cut or a burn', 'Stop. Get the first aider.']))),
      quiz('Induction test',
        question('Where should you be while the machine runs?', ['Beside it', 'Anywhere in the room', 'At the computer'], 1),
        chooseAll('What must be true before you press start?', ['The extraction is on', 'The work is held down', 'Someone is watching you', 'You wear eye protection'], [1, 2, 4]),
        question('A part looks loose. What do you do?', ['Tighten it and carry on', 'Stop and tell a mentor', 'Run it more slowly'], 2),
        matchPairs('Match each thing you notice to what you do.', ['Smoke', 'Stop, and keep the lid closed'], ['A burn', 'Get the first aider'], ['A new noise', 'Stop, and tell a mentor']))
    ]
  },
  {
    id: 'first-3d-print', name: 'Your first 3D print', size: 'course',
    about: 'A beginner’s course that ends with a finished print and the three faults everyone meets.',
    intro: 'Go from an idea to a finished print, and learn why prints fail.',
    settings: { accent: '#9acd6b', coverLayout: 'top' },
    lessons: [
      lesson('How printing works',
        intro({ title: 'What you will do', body: 'You will print a small test piece, look at it closely, and fix what you find.', minutes: 40, points: ['Prepare a model for printing', 'Load and start the printer', 'Spot and fix three common faults'] }),
        diagram('', ['Model', 'The shape'], ['Slice', 'Cut into layers'], ['Print', 'One layer at a time']),
        flashcards('', ['Filament', 'The plastic thread the printer melts'], ['Slicer', 'Turns a model into instructions for the printer'], ['Infill', 'The pattern inside the walls'], ['Support', 'Printed props that you snap off afterwards'])),
      lesson('Choose your material',
        table(['Material', 'Good for', 'Watch out for'], ['PLA', 'First prints and models', 'Softens in a hot car'], ['PETG', 'Parts that take a knock', 'Strings between parts'], ['TPU', 'Grips and feet', 'Print it slowly']),
        question('Which one would you pick for your first print?', ['PLA', 'PETG', 'TPU'], 1, 'Pick the one that forgives mistakes.')),
      lesson('Print it',
        process(['Clean the bed', 'Wipe it with alcohol and let it dry.'], ['Load the filament', 'Push until it comes out in an even line.'], ['Send the test piece', 'Use the standard settings.'], ['Watch the first layer', 'It should look flat and joined up.'], ['Let it cool', 'Then bend the plate, and the print comes off.']),
        callout('Careful', 'The nozzle is hot enough to burn you at once, and stays hot after the print ends.', 'filled')),
      lesson('Fix what went wrong',
        cards('numbers', ['It won’t stick', 'Clean the bed, then lower the nozzle a little.'], ['It strings', 'Lower the temperature by five degrees.'], ['It leans or shifts', 'Tighten the belts, and print more slowly.']),
        matchPairs('Match the fault to the fix.', ['It won’t stick', 'Clean the bed'], ['It strings', 'Lower the temperature'], ['It shifts', 'Tighten the belts']),
        reflection('What went wrong with your print, and what will you change next time?'),
        feedback())
    ]
  },
  {
    id: 'workshop-safety', name: 'Workshop safety', size: 'course',
    about: 'House rules for everyone who comes through the door, ending in a pass or fail test.',
    intro: 'The rules that keep everyone here safe, and why each one exists.',
    settings: { accent: '#f04236', navigation: 'sequential', passingScore: 100, requireQuiz: true, coverLayout: 'full' },
    lessons: [
      lesson('Before you start',
        statement('Everyone goes home with ten fingers.'),
        list('check', 'I’m wearing closed shoes.', 'My hair and sleeves are out of the way.', 'I know the two nearest ways out.'),
        callout('For the writer', 'Replace these rules with the ones from your own risk assessment.')),
      lesson('What to wear',
        cards('boxes', ['Eyes', 'Safety glasses wherever something cuts, grinds or sprays.'], ['Ears', 'Ear protection at the saws and the planer.'], ['Hands', 'Gloves for hot or sharp things, but never near anything that spins.']),
        question('When should you not wear gloves?', ['When you carry sheet metal', 'At the pillar drill', 'When you empty the kiln'], 2, 'Think about what a spinning tool does to fabric.')),
      lesson('If something goes wrong',
        process(['Stop the machine', 'Use the red button.'], ['Get help', 'Call out. Somebody will come.'], ['Look after the person', 'Leave the machine as it is.'], ['Write it down', 'Even if nobody was hurt.']),
        {
          type: 'scenario', title: 'A small cut', ending: '<p>Small cuts get reported too. The next one might not be small.</p>',
          scenes: [
            { id: 's1', name: 'Jo', html: '<p>It’s only a scratch. I’ll carry on.</p>', choices: [{ text: 'Stop and clean it first', reply: 'Good. That takes two minutes.', next: 's2' }, { text: 'Fine, if it doesn’t hurt', reply: 'Dust and oil get in. Try again.', next: 'again' }] },
            { id: 's2', name: 'Jo', html: '<p>All clean. Do we need to write it down?</p>', choices: [{ text: 'Yes, every time', reply: 'Right. That’s how we find the cause.', next: 'end' }, { text: 'No, it was tiny', reply: 'Then nobody fixes the sharp edge.', next: 'again' }] }
          ]
        }),
      quiz('Safety test',
        question('What do you do first in an accident?', ['Stop the machine', 'Fill in the form', 'Take a photo'], 1),
        question('When do you report a near miss?', ['Only if someone was hurt', 'Every time', 'If a mentor saw it'], 2),
        chooseAll('Where do you need safety glasses?', ['At the bench saw', 'At the grinder', 'In the café', 'At the drill'], [1, 2, 4]))
    ]
  },
  {
    id: 'electronics-basics', name: 'Electronics basics', size: 'course',
    about: 'From a battery and a light to a board that blinks, one small build at a time.',
    intro: 'Build three small circuits and understand what each part does.',
    settings: { accent: '#5c72b7', lessonHeader: 'filled' },
    lessons: [
      lesson('Your first circuit',
        intro({ title: 'What you need', body: 'Everything here runs on a 3-volt coin cell, so you can’t hurt yourself by touching it.', level: 1, minutes: 15, pointsTitle: 'On the bench', points: ['A 3-volt coin cell', 'A red LED', 'Tape'] }),
        text('Slide the LED over the coin cell, with the longer leg on the side marked +. It lights up because the current now has a way round.'),
        typeAnswer('Which leg of an LED goes to +? The … one.', 'longer', 'long', 'longest'),
        callout('If nothing happens', 'Turn the LED round. It only works one way.')),
      lesson('Meet the parts',
        flashcards('stack', ['Resistor', 'Limits the current'], ['LED', 'Turns current into light, in one direction only'], ['Switch', 'Opens and closes the circuit'], ['Capacitor', 'Stores a little charge']),
        matchPairs('Match each part to its job.', ['Resistor', 'Limits the current'], ['Switch', 'Opens the circuit'], ['Capacitor', 'Stores charge'])),
      lesson('Make a board blink',
        text('Connect the board with a USB cable, paste this in, and press Upload.'),
        { type: 'code', lang: 'Arduino', code: 'void setup() {\n  pinMode(LED_BUILTIN, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(LED_BUILTIN, HIGH);\n  delay(500);\n  digitalWrite(LED_BUILTIN, LOW);\n  delay(500);\n}', caption: 'The light goes on for half a second, then off for half a second.' },
        question('You want it to blink faster. What do you change?', ['HIGH to LOW', '500 to a smaller number', 'OUTPUT to INPUT'], 2, 'Which number sets how long it waits?'),
        list('check', 'It blinks.', 'I made it blink faster.', 'I made it blink in a pattern of my own.')),
      lesson('Learn to solder',
        process(['Heat both parts', 'Touch the pad and the wire with the iron for about two seconds.'], ['Feed the solder', 'Touch it to the joint, not to the iron.'], ['Take away the solder, then the iron', 'In that order.'], ['Hold still', 'Until the shine settles.']),
        compare(['A good joint', 'green', 'Shiny', 'Shaped like a small volcano'], ['A bad joint', 'red', 'Dull or lumpy', 'A ball that sits on top']),
        callout('Careful', 'The tip is at about 350 °C. Put the iron back in its stand every time, and open a window.', 'filled'),
        feedback())
    ]
  },
  {
    id: 'design-challenge', name: 'Design challenge', size: 'course',
    about: 'A project for a class or a club: find a problem, build an answer, and show it.',
    intro: 'Find a small problem near you, and make something that solves it.',
    settings: { accent: '#9acd6b', coverLayout: 'full' },
    lessons: [
      lesson('The challenge',
        statement('Make one thing that makes one person’s day easier.'),
        diagram('milestones', ['Session 1', 'Find a problem'], ['Session 2', 'Build a rough one'], ['Session 3', 'Test and improve'], ['Session 4', 'Show it']),
        callout('Your turn', 'Work in pairs. You have four sessions and whatever is in the scrap bin.', 'filled')),
      lesson('Find a problem',
        text('Watch someone do something ordinary: open a jar, carry a bag, find their keys. Write down the moment that annoys them.'),
        { type: 'chat', messages: [{ side: 'left', name: 'You', html: '<p>What’s the most annoying part of your morning?</p>' }, { side: 'right', name: 'Grandpa', html: '<p>I can’t see which key is which.</p>' }, { side: 'left', name: 'You', html: '<p>Show me what you do now?</p>' }] },
        reflection('Who are you making this for, and what gets in their way?')),
      lesson('Build a rough one',
        cards('numbers', ['Sketch', 'Draw three ideas in ten minutes.'], ['Choose', 'Pick the one you can test today.'], ['Build', 'Use cardboard and tape. Ugly is fine.']),
        { type: 'timeline', steps: [{ title: 'First 10 minutes', body: '<p>Sketch.</p>' }, { title: 'Next 30 minutes', body: '<p>Build.</p>' }, { title: 'Last 10 minutes', body: '<p>Let someone else try it, and say nothing.</p>' }] }),
      lesson('Test and show',
        compare(['Ask', 'green', 'What did you expect to happen?', 'Where did you get stuck?'], ['Don’t ask', 'red', 'Do you like it?', 'It’s good, isn’t it?']),
        reflection('What will you change after watching someone use it?'),
        list('check', 'I can say who it’s for in one sentence.', 'I can show what I changed, and why.', 'I tidied up.'))
    ]
  },
  {
    id: 'mentor-training', name: 'Training for mentors', size: 'course',
    about: 'For the people who help others learn: how to explain, watch, and step back.',
    intro: 'How to help someone make something without making it for them.',
    settings: { accent: '#000000', sidebar: 'closed' },
    lessons: [
      lesson('What a mentor does',
        statement('Keep your hands in your pockets.'),
        text('The learner holds the tool. You ask the next question. It takes longer, and it’s the whole point.'),
        diagram('stairs', ['Show', 'They watch'], ['Share', 'You do it together'], ['Step back', 'They do it, you watch'], ['Leave', 'They show someone else'])),
      lesson('Ask better questions',
        compare(['Instead of', 'plain', 'Do it like this.', 'That’s wrong.'], ['Try', 'accent', 'What do you think happens if …?', 'What did you expect to see?']),
        {
          type: 'scenario', title: 'A stuck learner', ending: '<p>They found it themselves, so they’ll find it again next time.</p>',
          scenes: [{ id: 's1', name: 'Mina', html: '<p>It doesn’t work. Can you fix it?</p>', choices: [{ text: 'Show me what you’ve tried', reply: 'Mina starts to explain, and spots the loose wire.', next: 'end' }, { text: 'Give it here', reply: 'It works now, but Mina doesn’t know why.', next: 'again' }] }]
        }),
      lesson('When to step in',
        sorting('Step in, or wait?', { 'Step in': ['A hand near the blade', 'No eye protection'], Wait: ['A crooked cut', 'A design you wouldn’t choose'] }),
        callout('Always', 'Safety is the one time you interrupt.', 'filled'),
        reflection('Think of someone who taught you well. What did they not do?'),
        feedback())
    ]
  },
  {
    id: 'one-skill', name: 'One skill in five minutes', size: 'microlearning',
    about: 'One page: why it matters, how to do it, and a quick check.',
    intro: '', settings: { accent: '#5c72b7' },
    lessons: [
      lesson('How to solder a clean joint',
        intro({ title: 'In five minutes', body: 'Learn to make a joint that holds, and to spot one that won’t.', minutes: 5, points: ['Heat the joint, not the solder', 'Tell a good joint from a bad one'] }),
        picture('wide'),
        process(['Heat both parts', 'Touch the pad and the wire for about two seconds.'], ['Feed the solder', 'Touch it to the joint, not to the iron.'], ['Hold still', 'Until the shine settles.']),
        compare(['Good', 'green', 'Shiny', 'Shaped like a small volcano'], ['Bad', 'red', 'Dull or lumpy', 'A ball that sits on top']),
        question('Where do you touch the solder?', ['To the tip of the iron', 'To the heated joint', 'To the wire, before you heat it'], 2, 'The joint has to be hot enough to melt it.'))
    ]
  },
  {
    id: 'tool-guide', name: 'Tool guide', size: 'microlearning',
    about: 'One page to read at the machine: checks, settings and faults. Prints well.',
    intro: '', settings: { accent: '#f04236' },
    lessons: [
      lesson('Laser cutter',
        callout('Before you start', 'Only for people who have passed the induction. ' + CHECK_THE_MANUAL, 'filled'),
        heading('Check first'),
        list('check', 'The extraction is on.', 'The lens is clean.', 'The fire blanket is within reach.'),
        heading('Settings to start from'),
        table(['Material', 'Power', 'Speed'], ['Cardboard, 3 mm', 'Your setting', 'Your setting'], ['Plywood, 3 mm', 'Your setting', 'Your setting'], ['Acrylic, 3 mm', 'Your setting', 'Your setting']),
        compare(['You can cut', 'green', 'Plywood', 'Cardboard', 'Acrylic'], ['Never cut', 'red', 'PVC: it gives off a poisonous gas', 'Polycarbonate: it burns']),
        heading('If something is wrong'),
        accordion(['It doesn’t cut through', 'Clean the lens, then check the focus.'], ['The edges are burnt', 'Go faster before you turn down the power.'], ['Something is on fire', 'Press the stop button, and keep the lid closed.']))
    ]
  }
];

// What a new project may start from: an empty course, an empty single lesson, or a template.
export const COURSE_STARTS = ['course', 'microlearning', ...COURSE_TEMPLATES.map((template) => template.id)];
