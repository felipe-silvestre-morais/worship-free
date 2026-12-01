# Security policy

## Supported versions

Only the latest release of WorshipFree receives security fixes. Please update before reporting.

## Reporting a vulnerability

**Please don't report security problems in public issues.**

Use GitHub's private reporting instead: go to the [Security tab](https://github.com/felipe-silvestre-morais/worship-free/security/advisories/new) and click **Report a vulnerability**. Include:

- what the problem is and what an attacker could do with it,
- the steps to reproduce it,
- the WorshipFree version and your operating system.

You should get a reply within 7 days. Once a fix is released, we'll credit you in the release notes unless you prefer not to be named.

## Areas of special interest

- **Phone remote:** the small server built into the app (port 7420) that phones on the local Wi-Fi connect to, including the PIN and the secret key in the link.
- **`.wfpack` files:** opening a pack shared by another church must never run code or write outside the app's data.
- **Saving and exporting files** through the desktop app.
