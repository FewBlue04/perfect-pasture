# Notices

## Original project

Perfect Pasture is based on [enclose-horse-solver](https://github.com/dyigitpolat/enclose-horse-solver)
by Yigit Polat, released under the MIT License. The original copyright notice is kept in
[LICENSE](LICENSE).

## Third-party components

| Component                                   | Where                    | License                     |
| ------------------------------------------- | ------------------------ | --------------------------- |
| [glpk.js](https://github.com/jvail/glpk.js) | `vendor/glpk/` (bundled) | GNU GPL (includes GNU GLPK) |
| [Preact](https://preactjs.com)              | npm dependency (bundled) | MIT                         |
| Bebas Neue, JetBrains Mono                  | Loaded from Google Fonts | SIL Open Font License 1.1   |

**Note:** glpk.js and GLPK are GPL-licensed, which is not compatible with distributing this project
under MIT alone. They are scheduled to be replaced by [HiGHS](https://highs.dev) (MIT) in the next
phase of work, before any public release.
