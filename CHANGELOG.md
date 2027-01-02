# Changelog

All notable changes to this project will be documented in this file.

## [0.0.2-alpha.5] - 2027-01-02

- feat(bot): add `client` and `publishCommands` (#182)
- fix(interactions): answer `defer()` by editing the original response (#183)
- feat(commands): infer option types from `choices` (#186)
- fix(events): start every handler of an event in the same tick (#181)
- feat(hooks): let `onError` send the error response without rethrowing (#184)
- feat(commands): add `onUnknownCommand` and check permissions after `beforeInteraction` (#185)
- docs: fix the install command and the quick start (#180)
- deps: Lock file maintenance (#179)
- deps: Update patch/minor dependencies (#178)

## [0.0.2-alpha.4] - 2026-12-29

- refactor: make the missing permission outcome explicit (#170)
- refactor: track the interaction response in one state (#172)
- fix: wait for in-flight autocomplete responses before the error fallback (#171)
- fix: run every after hook and report every error (#176)
- fix: complete pending collector reads when onEnd throws (#175)
- fix: run once event handlers only once across overlapping dispatches (#173)
- deps: Update patch/minor dependencies (#168)
- deps: Lock file maintenance (#169)
- deps: Lock file maintenance (#167)
- deps: Update patch/minor dependencies (#166)
- deps: Update Node.js to v26.15.1 (#165)
- deps: Lock file maintenance (#164)
- deps: Update Node.js to v26.15.0 (#163)
- deps: Update patch/minor dependencies (#162)
- deps: Lock file maintenance (#161)
- deps: Update Node.js to v26.14.0 (#160)
- deps: Update patch/minor dependencies (#159)
- chore(renovate): run on fridays and tidy config
- deps: Lock file maintenance (#158)
- deps: Update patch/minor dependencies (#157)
- deps: Lock file maintenance (#156)
- deps: Update patch/minor dependencies (#155)

## [0.0.2-alpha.3] - 2026-11-18

- deps: Lock file maintenance (#153)
- deps: Update patch/minor dependencies (#152)
- deps: Update Node.js to v26.13.1 (#151)
- refactor: group src by feature and run all interactions through one pipeline
- deps: Lock file maintenance (#150)
- deps: Update patch/minor dependencies (#148)
- deps: Update Node.js to v26 (#149)
- deps: Lock file maintenance (#146)
- deps: Update Node.js to v24.22.1 (#144)
- deps: Update patch/minor dependencies (#145)
- deps: Lock file maintenance (#143)
- deps: Update Node.js to v24.22.0 (#142)
- deps: Update patch/minor dependencies (#141)
- deps: Lock file maintenance (#140)
- deps: Update patch/minor dependencies (#139)
- chore: remove plans
- deps: Lock file maintenance (#138)
- deps: Update patch/minor dependencies (#137)
- deps: Lock file maintenance (#136)
- deps: Update patch/minor dependencies (#135)
- chore: delete CLAUDE.md symlink
- deps: Lock file maintenance (#134)
- deps: Update patch/minor dependencies (#133)
- chore: bump discord.js
- deps: Lock file maintenance (#132)
- deps: Update pnpm to v12 (#131)
- deps: Update patch/minor dependencies (#129)
- deps: Update Node.js to v24.21.0 (#130)
- deps: Lock file maintenance (#128)
- deps: Update patch/minor dependencies (#127)
- deps: Lock file maintenance (#126)
- deps: Update Node.js to v24.20.0 (#124)
- deps: Update patch/minor dependencies (#125)
- deps: Lock file maintenance (#123)
- deps: Update patch/minor dependencies (#122)
- deps: Lock file maintenance (#121)
- deps: Update patch/minor dependencies (#120)
- deps: Lock file maintenance (#119)
- deps: Update patch/minor dependencies (#117)
- deps: Update Node.js to v24.19.0 (#118)
- deps: Lock file maintenance (#116)
- deps: Update Node.js to v24.18.1 (#114)
- deps: Update patch/minor dependencies (#115)
- chore: schedule Renovate updates for Saturday mornings
- deps: Update dependency discord-api-types to v0.38.51 (#112)
- deps: Update patch/minor dependencies (#111)
- deps: Update patch/minor dependencies (#110)
- deps: Update patch/minor dependencies (#109)
- deps: Update patch/minor dependencies (#108)
- deps: Lock file maintenance (#107)
- deps: Update pnpm to v11.15.0 (#106)
- deps: Update patch/minor dependencies (#105)
- deps: Update patch/minor dependencies (#104)
- deps: Update actions/setup-node action to v7 (#103)
- deps: Update patch/minor dependencies (#102)
- deps: Update dependency tsdown to ^0.22.5 (#101)
- deps: Update dependency typescript to v7 (#96)
- deps: Lock file maintenance (#100)
- deps: Update pnpm to v11.11.0 (#99)

## [0.0.2-alpha.2] - 2026-07-10

- feat: expose bot on handler contexts

## [0.0.2-alpha.1] - 2026-07-10

- feat: support incremental command migrations
- deps: Update dependency tsdown to ^0.22.4 (#95)
- deps: Update patch/minor dependencies to v3.0.0-dev.1783513686-6e81ea771 (#94)
- deps: Update patch/minor dependencies (#93)
- deps: Lock file maintenance (#91)
- deps: Update patch/minor dependencies (#92)
- deps: Update patch/minor dependencies (#90)

## [0.0.2-alpha.0] - 2026-07-02

- ci: Update workflows to include publint and adjust release inputs
- deps: Lock file maintenance (#88)
- deps: Update patch/minor dependencies to v3.0.0-dev.1782606054-b9c59f784 (#87)
- deps: Update patch/minor dependencies to v3.0.0-dev.1782477336-8ceabfc27 (#86)
- deps: Update patch/minor dependencies (#85)
- deps: Update patch/minor dependencies (#83)
- chore: separate runtime Node version from engine floor
- deps: Update Node.js runtime (#82)
- chore: move Renovate config to JSONC
- chore: group Node.js runtime Renovate updates
- deps: Lock file maintenance (#81)
- deps: Update patch/minor dependencies (#80)
- deps: Update patch/minor dependencies to v0.38.49 (#79)
- deps: Update actions/checkout action to v7 (#78)
- deps: Update patch/minor dependencies (#77)
- deps: Update patch/minor dependencies (#76)
- feat(hooks): add event and autocomplete onError hooks
- fix(interactions): reject duplicate component acknowledgements clearly
- refactor(collectors): share timed await implementation
- test(collectors): harden timeout and modal coverage
- test(guards): cover context type guard behavior
- docs(package): make published setup accurate
- fix(interactions): route concurrent replies as follow-ups
- fix(dispatch): preserve event handling after interaction errors
- deps: Lock file maintenance (#75)
- deps: Update patch/minor dependencies to v3.0.0-dev.1781396633-c6c78868c (#74)
- deps: Update patch/minor dependencies to v3.0.0-dev.1781353734-c20fdd797 (#73)
- deps: Update patch/minor dependencies to v11.6.0 (#72)
- deps: Update patch/minor dependencies to v11.5.3 (#71)
- deps: Update patch/minor dependencies (#70)
- deps: Lock file maintenance (#69)
- deps: Update patch/minor dependencies to v11.5.2 (#68)
- deps: Update patch/minor dependencies to ^0.22.2 (#67)
- deps: Update patch/minor dependencies to v11.5.1 (#66)
- deps: Update patch/minor dependencies (#65)
- deps: Lock file maintenance (#64)
- deps: Update pnpm to v11.5.0 (#63)
- deps: Update dependency tsdown to ^0.22.1 (#62)
- deps: Update pnpm to v11.4.0 (#61)
- deps: Update patch/minor dependencies (#60)
- Add minimumReleaseAgeExclude for discordjs packages
- deps: Lock file maintenance (#59)
- deps: Update patch/minor dependencies (#58)
- deps: Update pnpm to v11.2.2 (#57)
- deps: Update patch/minor dependencies (#56)
- deps: Lock file maintenance (#55)
- deps: Update patch/minor dependencies (#54)
- deps: Update pnpm to v11.1.2 (#53)
- deps: Update patch/minor dependencies (#52)
- deps: Lock file maintenance (#51)
- deps: Update pnpm to v11.0.9 (#50)
- deps: Update dependency tsdown to ^0.22.0 (#49)

## [0.0.2-next.0] - 2026-05-08

- Add prerelease support to release workflows
- Propagate handler errors after fallback responses
- deps: Update pnpm to v11.0.8 (#47)
- deps: Update patch/minor dependencies (#46)
- Upgrade pnpm to v11
- deps: Lock file maintenance (#45)
- deps: Update patch/minor dependencies (#44)
- deps: Lock file maintenance (#43)
- deps: Update patch/minor dependencies (#42)
- deps: Update patch/minor dependencies (#41)
- deps: Update patch/minor dependencies (#40)
- deps: Update patch/minor dependencies (#39)
- deps: Update patch/minor dependencies (#38)
- deps: Update patch/minor dependencies to v3.0.0-dev.1776125601-58c5ebdd0 (#37)
- deps: Update softprops/action-gh-release action to v3 (#36)
- deps: Update pnpm/action-setup action to v6 (#35)
- deps: Update dependency discord-api-types to v0.38.45 (#34)
- deps: Lock file maintenance (#31)
- deps: Update patch/minor dependencies to v3.0.0-dev.1775779790-aa1e6be79 (#33)
- deps: Update patch/minor dependencies (#32)
- chore(deps): bump defu in the npm_and_yarn group across 1 directory (#30)
- deps: Update dependency discord-api-types to v0.38.44 (#29)
- deps: Update patch/minor dependencies (#28)
- deps: Update patch/minor dependencies (#27)
- deps: Update dependency discord-api-types to v0.38.43 (#26)
- deps: Update patch/minor dependencies (#25)
- deps: Lock file maintenance (#24)
- deps: Update dependency tsdown to ^0.21.6 (#23)
- deps: Update patch/minor dependencies (#22)
- chore: upgrade to TypeScript 6
- deps: Lock file maintenance (#19)
- deps: Update patch/minor dependencies (#18)
- deps: Update pnpm/action-setup action to v5 (#17)
