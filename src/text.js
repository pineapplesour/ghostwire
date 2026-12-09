// Plain-language text for each misconception facet (shown to learners and teachers).
export const FACET_TEXT = {
  CC: {
    name: "Battery = fixed current",
    belief: "The battery always pushes out the same amount of current, whatever you connect.",
    reality: "An ideal battery keeps a fixed push (voltage). The current depends on what you connect: more bulbs in a row means less current, more branches means more.",
    bridge: "Think of a pump that holds the same pressure, not one that always moves the same amount of water.",
    source: "McDermott & Shaffer 1992",
  },
  USE: {
    name: "Current gets used up",
    belief: "Each bulb uses up some current, so less flows back to the battery.",
    reality: "Current is the flow of charge, and in one loop it is the same everywhere. What a bulb uses is energy, not charge. Count the dots: as many come back as go out.",
    bridge: "A bicycle chain moves at the same speed all the way round, even though it does work at the back wheel.",
    source: "Osborne 1983; Shipstone 1984",
  },
  EQ: {
    name: "Even split at a fork",
    belief: "At a fork, current splits evenly between the branches.",
    reality: "Current splits by how easy each branch is. A branch with one bulb gets twice the current of a branch with two bulbs in a row.",
    bridge: "Two exits from a hall: more people leave through the wide door than the narrow one.",
    source: "Engelhardt & Beichner 2004 (\"local reasoning\")",
  },
  SHORT: {
    name: "Bare wire changes nothing",
    belief: "A plain wire connected across a bulb doesn't change anything.",
    reality: "A bare wire is an almost zero-resistance path. Nearly all the current takes it and the bulb goes out: a short circuit.",
    bridge: "Give water a wide-open bypass pipe and almost none goes through the narrow one.",
    source: "Engelhardt & Beichner 2004",
  },
};
