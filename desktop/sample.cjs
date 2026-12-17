const path = require('node:path')
const fs = require('node:fs')
const { writeNew } = require('./vault.cjs')

const name = 'The dawn chorus.md'
const report = `# Why do city birds sing earlier?

A fictional field study · Urban ecology

As the city wakes, a chorus of birds often begins well before sunrise. Is the earlier start a response to streetlights, or are birds getting ahead of the morning rush?

## A comparison across three habitats

Over 21 mornings, observers recorded the first sustained song at 18 sites. They grouped the sites by their surroundings and calculated the average number of minutes each chorus began before sunrise.

Woodland  12 min
Parkland  24 min
City center  42 min

## Interpreting the difference

The earliest songs came from the brightest sites. But the busiest roads were also concentrated there, and their traffic picked up shortly after dawn. The recordings alone cannot isolate the effects of light and noise.

To distinguish the two explanations, the team proposed repeating the study on streets where lamps are dimmed overnight while traffic patterns stay stable.`

const note = `The chorus started 30 minutes earlier in the city center than in the woodland. Both places were observed over the same three weeks.

My first instinct was to put this down to artificial light. But singing before rush hour could also make it easier for birds to hear one another.

What happens on a quiet, brightly lit street?`

function seedDemo(vault) {
  const followUp = path.join(vault.dir('Sources'), 'A quieter dawn.md')
  const added = path.join(vault.root, '.sample-followup')
  if (!fs.existsSync(added)) {
    if (!fs.existsSync(followUp))
      writeNew(
        followUp,
        `# A quieter dawn

Fictional follow-up · Urban ecology

To separate the effects of light and noise, researchers compared blocks where street lamps were dimmed with blocks where they stayed bright. Traffic patterns stayed stable for three weeks.

The dawn chorus started nine minutes later on the dimmed blocks. No change was detected on the other blocks. The city picked the blocks, so the groups may have differed in other ways.`,
      )
    writeNew(added, '')
  }
  const flag = path.join(vault.root, '.sample-created')
  if (fs.existsSync(flag)) return
  const files = [
    [path.join(vault.dir('Sources'), name), report],
    [vault.notePath(name), note],
    [
      path.join(vault.dir('Sources'), 'Library hours.md'),
      `# A library stays open late

Fictional campus report

For four weeks before exams the library stayed open until 9 pm. Average daily entries rose from 500 to 600 compared with the previous four weeks.

Evening tutoring started on the first day of the trial. A student who left and came back on the same day counted twice.`,
    ],
    [
      path.join(vault.dir('Sources'), 'Two branches compared.md'),
      `# Two branches compared

Fictional follow-up report

Next semester both branches offered the same online tutoring during exams. East stayed open until 9 pm and West closed at 6 pm.

Compared with last year’s exam period, entries rose 12% at East and 10% at West. East had also opened a new study room. Neither branch counted individual visitors.`,
    ],
  ]
  for (const [file, body] of files) if (!fs.existsSync(file)) writeNew(file, body)
  writeNew(flag, '')
}

module.exports = { seedDemo, name }

// A deterministic walkthrough that exercises the same validation as a model response.
module.exports.walkthrough = [
  {
    topic: 'Dawn chorus',
    summary:
      'In this fictional study, the city chorus started 30 minutes earlier than the woodland chorus.',
    quote: 'Woodland 12 min Parkland 24 min City center 42 min',
    page: 1,
  },
  {
    topic: 'Light and traffic noise',
    summary:
      'The observations leave two explanations open. Brighter streets also had more traffic, so this comparison cannot isolate the effects.',
    quote: 'The recordings alone cannot isolate the effects of light and noise.',
    page: 1,
  },
]
