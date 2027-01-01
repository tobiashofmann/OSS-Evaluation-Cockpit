# ADR-019: Visual regression tests with a browser in a container

- Status: accepted
- Date: 2027-01-01

## Context
The unit tests cover the logic, but not the screens. A broken build, a missing component or a wrong color was only found by hand. Comparing screenshots finds such errors quickly, but fonts and drawing differ between operating systems: a screenshot from a Mac never matches one from the Linux runner of GitHub.

## Decision
- **Playwright** opens every page once and compares one screenshot. These tests are for failing fast: no clicks, no details. Detailed UI tests can use the same tool later.
- The **browser** always runs in the Playwright container, on GitHub and on every computer, with Podman or Docker. The image follows the installed Playwright version, so both cannot drift apart.
- The **tests** run on the computer itself and control the browser through a local port. So they work in the terminal, in VS Code and on GitHub in the same way. Playwright starts and stops the container.
- The container sees no file of the project except the Playwright package, and its port is only open on the same computer. The address contains a random part for every run, so a website open on this computer cannot control the browser.
- **No web server and no internet:** the test answers every request itself, from the build and from test data. An unexpected request fails the test.
- The app is **built before the tests** if the source is newer than the last build. Otherwise, a test in VS Code could check an old version of the app.
- **Own test data** with fixed dates and a fixed clock. The tests read neither `config/` nor `data/`, so a new threshold or a new evaluation does not change a screenshot.
- The screenshots are **committed**, so a pull request shows how a page changes.

## Consequences
- Every wanted change of a screen needs new screenshots (`npm run test:visual:update`) and a look at them.
- Contributors need Podman or Docker for this. Without it, GitHub runs the tests and offers the differences as a download.
- A Mac with an ARM processor and an Intel computer draw the same pixels, except for shadows that differ by one color step. The tests allow this small color difference, but not a single pixel beyond it.
- A new version of Playwright brings a new browser and can change all screenshots. Dependabot updates it in a pull request of its own.
