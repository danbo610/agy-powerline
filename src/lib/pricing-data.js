// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors
// Pricing snapshot synced from Enzoo404/gravitybox assets/pricing-feed.json
"use strict";

module.exports = {
  "version": "2026-12-19-r2",
  "updatedAt": "2026-12-19T02:26:00Z",
  "aliases": {
    "gemini-pro-orchestrator-g1-pro": "gemini-4-argon",
    "gemini-pro-orchestrator-argon": "gemini-4-argon",
    "gemini-pro-orchestrator-carbon": "gemini-4-carbon",
    "gemini-pro-orchestrator-neon": "gemini-4-neon",
    "gemini-pro-orchestrator-helium": "gemini-helium",
    "gemini-pro-orchestrator": "gemini-4-argon",
    "orchestrator (argon)": "gemini-4-argon",
    "Orchestrator (Argon)": "gemini-4-argon",
    "orchestrator (carbon)": "gemini-4-carbon",
    "Orchestrator (Carbon)": "gemini-4-carbon",
    "orchestrator (neon)": "gemini-4-neon",
    "Orchestrator (Neon)": "gemini-4-neon",
    "orchestrator (helium)": "gemini-helium",
    "Orchestrator (Helium)": "gemini-helium",
    "gemini-flash-worker-agy": "gemini-3.8-flash",
    "gemini-flash-worker": "gemini-3.8-flash",
    "Gemini Flash": "gemini-3.8-flash",
    "gemini-flash": "gemini-3.8-flash",
    "gemini-4-carbon-tiered": "gemini-4-carbon",
    "gemini-4-carbon-tiered-low": "gemini-4-carbon",
    "gemini-4-carbon-tiered-medium": "gemini-4-carbon",
    "gemini-4-carbon-tiered-high": "gemini-4-carbon",
    "gemini-4-carbon-tiered-xhigh": "gemini-4-carbon",
    "gemini-4-carbon-tiered-extra": "gemini-4-carbon",
    "gemini-4-carbon-tiered-extra-high": "gemini-4-carbon",
    "gemini-4-hydrogen-tiered": "gemini-4-hydrogen",
    "gemini-4-hydrogen-tiered-low": "gemini-4-hydrogen",
    "gemini-4-hydrogen-tiered-medium": "gemini-4-hydrogen",
    "gemini-4-hydrogen-tiered-high": "gemini-4-hydrogen",
    "gemini-4-hydrogen-tiered-xhigh": "gemini-4-hydrogen",
    "gemini-4-hydrogen-tiered-extra": "gemini-4-hydrogen",
    "gemini-4-hydrogen-tiered-extra-high": "gemini-4-hydrogen",
    "gemini-4-neon-tiered": "gemini-4-neon",
    "gemini-4-neon-tiered-low": "gemini-4-neon",
    "gemini-4-neon-tiered-medium": "gemini-4-neon",
    "gemini-4-neon-tiered-high": "gemini-4-neon",
    "gemini-4-neon-tiered-xhigh": "gemini-4-neon",
    "gemini-4-neon-tiered-extra": "gemini-4-neon",
    "gemini-4-neon-tiered-extra-high": "gemini-4-neon",
    "gemini-helium-tiered": "gemini-helium",
    "gemini-helium-tiered-low": "gemini-helium",
    "gemini-helium-tiered-medium": "gemini-helium",
    "gemini-helium-tiered-high": "gemini-helium",
    "gemini-helium-tiered-xhigh": "gemini-helium",
    "gemini-helium-tiered-extra": "gemini-helium",
    "gemini-helium-tiered-extra-high": "gemini-helium",
    "gemini-4-helium": "gemini-helium",
    "gemini-4-helium-tiered": "gemini-helium",
    "gemini-4-helium-tiered-low": "gemini-helium",
    "gemini-4-helium-tiered-medium": "gemini-helium",
    "gemini-4-helium-tiered-high": "gemini-helium",
    "gemini-4-helium-tiered-xhigh": "gemini-helium",
    "gemini-4-helium-tiered-extra": "gemini-helium",
    "gemini-4-helium-tiered-extra-high": "gemini-helium",
    "MODEL_PLACEHOLDER_M556": "gemini-helium",
    "MODEL_PLACEHOLDER_M667": "gemini-4-carbon",
    "MODEL_PLACEHOLDER_M668": "gemini-4-argon",
    "MODEL_PLACEHOLDER_M669": "gemini-3.8-flash",
    "MODEL_PLACEHOLDER_M681": "gemini-4-argon"
  },
  "prices": {
    "gemini-3.8-flash": [
      {
        "input": 0.75,
        "output": 3.75,
        "cached": 0.075,
        "validUntil": "2026-12-31T23:59:59Z"
      },
      {
        "input": 1.5,
        "output": 7.5,
        "cached": 0.15,
        "validFrom": "2027-01-01T00:00:00Z"
      }
    ],
    "gemini-3.8-pro": [
      {
        "input": 4,
        "output": 18,
        "cached": 0.4
      }
    ],
    "gemini-3.1-pro": [
      {
        "input": 2,
        "output": 12,
        "cached": 0.2,
        "contextTiers": [
          {
            "thresholdTokens": 200000,
            "input": 4,
            "output": 18,
            "cached": 0.4
          }
        ]
      }
    ],
    "gemini-3-pro": [
      {
        "input": 2,
        "output": 12,
        "cached": 0.2,
        "contextTiers": [
          {
            "thresholdTokens": 200000,
            "input": 4,
            "output": 18,
            "cached": 0.4
          }
        ]
      }
    ],
    "gemini-2.5-pro": [
      {
        "input": 1.25,
        "output": 10,
        "cached": 0.125,
        "contextTiers": [
          {
            "thresholdTokens": 200000,
            "input": 2.5,
            "output": 15,
            "cached": 0.25
          }
        ]
      }
    ],
    "gemini-2.5-flash": [
      {
        "input": 0.3,
        "output": 2.5,
        "cached": 0.03,
        "validFrom": "2026-11-12T00:00:00Z"
      }
    ],
    "gemini-4-argon": [
      {
        "input": 2,
        "output": 10,
        "cached": 0.1,
        "validUntil": "2026-11-30T23:59:59Z"
      },
      {
        "input": 4,
        "output": 20,
        "cached": 0.2,
        "validFrom": "2026-12-01T00:00:00Z"
      }
    ],
    "gemini-4-carbon": [
      {
        "input": 2,
        "output": 10,
        "cached": 0.1,
        "validUntil": "2026-11-30T23:59:59Z"
      },
      {
        "input": 4,
        "output": 20,
        "cached": 0.2,
        "validFrom": "2026-12-01T00:00:00Z"
      }
    ],
    "gemini-4-hydrogen": [
      {
        "input": 1.5,
        "output": 7.5,
        "cached": 0.075,
        "cacheWrite": 0,
        "validUntil": "2027-01-11T23:59:59Z"
      },
      {
        "input": 1.5,
        "output": 7.5,
        "cached": 0.075,
        "cacheWrite": 1.875,
        "validFrom": "2027-01-12T00:00:00Z"
      }
    ],
    "gemini-helium": [
      {
        "input": 1.5,
        "output": 7.5,
        "cached": 0.075,
        "cacheWrite": 0,
        "validUntil": "2027-01-11T23:59:59Z"
      },
      {
        "input": 1.5,
        "output": 7.5,
        "cached": 0.075,
        "cacheWrite": 1.875,
        "validFrom": "2027-01-12T00:00:00Z"
      }
    ],
    "gemini-4-neon": [
      {
        "input": 3,
        "output": 15,
        "cached": 0.15,
        "cacheWrite": 0,
        "validUntil": "2027-01-11T23:59:59Z"
      },
      {
        "input": 3,
        "output": 15,
        "cached": 0.15,
        "cacheWrite": 3.75,
        "validFrom": "2027-01-12T00:00:00Z"
      }
    ],
    "claude-opus-5-5": [
      {
        "input": 5,
        "output": 25,
        "cached": 0.5,
        "cacheWrite": 6.25,
        "validUntil": "2026-10-31T23:59:59Z"
      },
      {
        "input": 4,
        "output": 20,
        "cached": 0.2,
        "cacheWrite": 5,
        "validFrom": "2026-11-01T00:00:00Z"
      }
    ],
    "claude-sonnet-5-5": [
      {
        "input": 3,
        "output": 15,
        "cached": 0.3,
        "cacheWrite": 3.75,
        "validUntil": "2026-10-31T23:59:59Z"
      },
      {
        "input": 2,
        "output": 10,
        "cached": 0.1,
        "cacheWrite": 2.5,
        "validFrom": "2026-11-01T00:00:00Z"
      }
    ],
    "claude-opus-4-6": [
      {
        "input": 5,
        "output": 25,
        "cached": 0.5,
        "cacheWrite": 6.25
      }
    ],
    "claude-sonnet-4-6": [
      {
        "input": 3,
        "output": 15,
        "cached": 0.3,
        "cacheWrite": 3.75
      }
    ],
    "claude-3-7-sonnet": [
      {
        "input": 3,
        "output": 15,
        "cached": 0.3,
        "cacheWrite": 3.75
      }
    ],
    "claude-3-5-sonnet": [
      {
        "input": 3,
        "output": 15,
        "cached": 0.3,
        "cacheWrite": 3.75
      }
    ],
    "claude-3-5-haiku": [
      {
        "input": 1,
        "output": 5,
        "cached": 0.1,
        "cacheWrite": 1.25
      }
    ],
    "gpt-4o": [
      {
        "input": 2.5,
        "output": 10,
        "cached": 1.25
      }
    ],
    "gpt-4o-mini": [
      {
        "input": 0.15,
        "output": 0.6,
        "cached": 0.075
      }
    ],
    "gemini-2.5-flash-lite": [
      {
        "input": 0.1,
        "output": 0.4,
        "cached": 0.01
      }
    ],
    "gemini-3.5-flash-lite": [
      {
        "input": 0.3,
        "output": 2.5,
        "cached": 0.03
      }
    ]
  }
};
