# Changelog

## [1.6.0](https://github.com/TheGoatedDev/mylife/compare/v1.5.0...v1.6.0) (2026-12-06)


### Features

* **web:** bolder fast strip and side-by-side columns for overlapping items ([#30](https://github.com/TheGoatedDev/mylife/issues/30)) ([ac2a162](https://github.com/TheGoatedDev/mylife/commit/ac2a1620183965fcae3124b38c1a2d240efb4a8f))

## [1.5.0](https://github.com/TheGoatedDev/mylife/compare/v1.4.0...v1.5.0) (2026-12-06)


### Features

* fasting tracker with planned fasts ([#28](https://github.com/TheGoatedDev/mylife/issues/28)) ([1e502e9](https://github.com/TheGoatedDev/mylife/commit/1e502e94c58f19c8a304bfc84195075d793ddc92))

## [1.4.0](https://github.com/TheGoatedDev/mylife/compare/v1.3.1...v1.4.0) (2026-12-06)


### Features

* **web:** default the place picker to a one-off event ([#25](https://github.com/TheGoatedDev/mylife/issues/25)) ([8118d53](https://github.com/TheGoatedDev/mylife/commit/8118d534c806e57b0aec67a34db82965bc0fed06))

## [1.3.1](https://github.com/TheGoatedDev/mylife/compare/v1.3.0...v1.3.1) (2026-12-06)


### Bug Fixes

* **email:** render the redeem email under tsx in production ([f27cd57](https://github.com/TheGoatedDev/mylife/commit/f27cd577833fcecdbce716bc0437819d2ae4b7b2))

## [1.3.0](https://github.com/TheGoatedDev/mylife/compare/v1.2.0...v1.3.0) (2026-12-06)


### Features

* email redeems through Resend, cc'ing a saved list ([19fd100](https://github.com/TheGoatedDev/mylife/commit/19fd10039e16ac936a273a12afda375c92826fa2))
* fill a reward's kcal from its menu link ([1a7e717](https://github.com/TheGoatedDev/mylife/commit/1a7e717ec9b370967d8c282e3b8e79a0422776d8))
* mark started blocks done to earn kcal ([943ca19](https://github.com/TheGoatedDev/mylife/commit/943ca19b86c128ad91b259df83ed8ca0fe7b5dfb))
* **mcp:** complete workouts and redeem rewards from Claude ([6c6877d](https://github.com/TheGoatedDev/mylife/commit/6c6877ddb2146b63b0c7436bac9833b2d138be6f))
* rewards page to spend earned kcal on takeaways ([cf57780](https://github.com/TheGoatedDev/mylife/commit/cf5778069c7b36975cc472225a819c712da8c557))


### Bug Fixes

* **web:** icon-only sign out on phones so six nav links fit ([29dda1e](https://github.com/TheGoatedDev/mylife/commit/29dda1ebe920b962c77cb0585575b53545426933))
* **web:** keep rewards sections compact on tall screens ([5d4ba95](https://github.com/TheGoatedDev/mylife/commit/5d4ba958ed7026408906ba6d12801dd86a41d6ec))
* **web:** rewards page fits a phone without sideways scroll ([947442b](https://github.com/TheGoatedDev/mylife/commit/947442b5fcfe893400b71e0870b40dae8b63874d))

## [1.2.0](https://github.com/TheGoatedDev/mylife/compare/v1.1.1...v1.2.0) (2026-12-06)


### Features

* connect any calendar, several at once, with event titles ([e51e85f](https://github.com/TheGoatedDev/mylife/commit/e51e85f8d0d2527d3bc87e9890d9b1cc7779cff5))
* fix clashes with events and busy time mid-week ([a68c8c4](https://github.com/TheGoatedDev/mylife/commit/a68c8c4bcbf062e0bb0a348e5e95dd450a8200b0))
* **mcp:** event tools, clashes in get_week, clash-only planning ([18c974c](https://github.com/TheGoatedDev/mylife/commit/18c974c62e69d03970c96e54d22a5d8ab1478213))
* one-off events on the week grid ([2ccaa57](https://github.com/TheGoatedDev/mylife/commit/2ccaa577245b966bf87d17f8d5db7abc71970462))
* plan around events and plan the rest of this week ([0d3c6de](https://github.com/TheGoatedDev/mylife/commit/0d3c6de0ffa767ba90fb0198248c98b15212180b))
* remind before events and publish them in the calendar feed ([9d1ac19](https://github.com/TheGoatedDev/mylife/commit/9d1ac19c6cb12c276a726bb06c37f7b1f2fff7df))
* **telemetry:** count event reminders in the reminder cron event ([4d974ef](https://github.com/TheGoatedDev/mylife/commit/4d974ef9b62509d1cbfed3864ec40cca326732ce))


### Bug Fixes

* **web:** say 1 busy time, not 1 busy times ([9425326](https://github.com/TheGoatedDev/mylife/commit/94253267e79d097e8cabe17538d5cd4c81dab68f))

## [1.1.1](https://github.com/TheGoatedDev/mylife/compare/v1.1.0...v1.1.1) (2026-12-06)


### Bug Fixes

* **web:** open the block editor next to the clicked block ([e548553](https://github.com/TheGoatedDev/mylife/commit/e54855306467f9fa5695dee09686f3af49a79010))

## [1.1.0](https://github.com/TheGoatedDev/mylife/compare/v1.0.2...v1.1.0) (2026-12-05)


### Features

* mcp server so claude can read and plan my week ([2c68ac3](https://github.com/TheGoatedDev/mylife/commit/2c68ac3b9b7d809f2e38ec5c19d6af399bcc9f21))


### Bug Fixes

* **db:** keep the api alive when postgres drops idle connections ([14d3b2d](https://github.com/TheGoatedDev/mylife/commit/14d3b2dc3c99a4d42f880462040abf9f289b4ec9))
* **web:** style switches from the radix data-state attribute ([08bb765](https://github.com/TheGoatedDev/mylife/commit/08bb76552b83b7ca0218c1f48516274231f24197))

## [1.0.2](https://github.com/TheGoatedDev/mylife/compare/v1.0.1...v1.0.2) (2026-12-05)


### Bug Fixes

* **ci:** start coolify deploys with post and stop when none starts ([c8a7d9c](https://github.com/TheGoatedDev/mylife/commit/c8a7d9c93d1ed669bbc74ca5e3d1ee66ce0179f3))

## [1.0.1](https://github.com/TheGoatedDev/mylife/compare/v1.0.0...v1.0.1) (2026-12-05)


### Bug Fixes

* **ci:** print coolify's reply to the image update ([231de81](https://github.com/TheGoatedDev/mylife/commit/231de81537ff2fa1a5cad03240bcd90201d8f7dc))
* **ci:** show coolify's error body when a deploy call fails ([20d9f0c](https://github.com/TheGoatedDev/mylife/commit/20d9f0c47fb6041a34bbadbb93d5bfc8191172bf))
* keep release please's manifest out of biome ([7c85a5e](https://github.com/TheGoatedDev/mylife/commit/7c85a5e41fd6fd1b8ed6aab1f3c88a9fbe95f5ce))

## 1.0.0 (2026-12-05)


### Features

* **api-client:** generate typed client and query hooks with Kubb ([34040f5](https://github.com/TheGoatedDev/mylife/commit/34040f5d7f64b024def584bcd218f29ae44b7239))
* **api:** plan a week from goals with a deterministic solver ([a2216fd](https://github.com/TheGoatedDev/mylife/commit/a2216fded751b265704964929fb48ad6fb9c9b5c))
* **api:** read busy time from a Proton calendar link ([4c79b86](https://github.com/TheGoatedDev/mylife/commit/4c79b869fd0a564994988658f9d2533508eb5a81))
* **api:** rules for follows, precedes, gap, window and overlap ([b8048be](https://github.com/TheGoatedDev/mylife/commit/b8048be683960b49d54094a7f44fa19f7008a1ff))
* block types and hand-placed blocks on the week grid ([ec1288d](https://github.com/TheGoatedDev/mylife/commit/ec1288d206dcd63d6d56d4be5fbe0dc03407f057))
* installable pwa with web push reminders before blocks ([889ca35](https://github.com/TheGoatedDev/mylife/commit/889ca35fff78353455789522a5a93cd91575a3f2))
* overlap rules can require one block fully inside the other ([2f95373](https://github.com/TheGoatedDev/mylife/commit/2f953737755f21eb5e07b49aa6f088e9b96b0b02))
* production image, release please and coolify deploy ([a9f3254](https://github.com/TheGoatedDev/mylife/commit/a9f3254b42664b917b9e0255c60172e0c1749c61))
* seed my week; busy time above blocks; stable stacking ([9254659](https://github.com/TheGoatedDev/mylife/commit/9254659d3bd93e59b0648cf3498a28a6530c2d93))
* subscribable calendar feed of my blocks for Proton ([f58f730](https://github.com/TheGoatedDev/mylife/commit/f58f7309d7ee51ae885b11e5911864f7a8ffc775))
* **telemetry:** wide events with OpenTelemetry ([c67bd5d](https://github.com/TheGoatedDev/mylife/commit/c67bd5d5a189133c78dde2837458908dd38dbeac))
* walking skeleton with owner login and empty week ([657528f](https://github.com/TheGoatedDev/mylife/commit/657528f03eb39e8bd85aace8cd2bc979dd6389a0))
* **web:** connect Proton and show busy time on the week ([7647d89](https://github.com/TheGoatedDev/mylife/commit/7647d898f5084b7b9f5c00893e34963f2be04c8c))
* **web:** rules screen and rule warnings on the week ([704cd63](https://github.com/TheGoatedDev/mylife/commit/704cd639a4445f059c765f5c5c2b386ebdd956ed))
* **web:** week planning preview with accept and discard; goals in rules ([bbcfe92](https://github.com/TheGoatedDev/mylife/commit/bbcfe927a5fc170002392ab761ab86f0119ef823))
* work day containers, lunch splits and repeat-inside ([cdeef97](https://github.com/TheGoatedDev/mylife/commit/cdeef9710c32152480bc4c3b6348d5ef108f9e44))


### Bug Fixes

* **web:** block edits on blocks that are still saving ([63d19e6](https://github.com/TheGoatedDev/mylife/commit/63d19e6179093d5e56903f762a053e68e4ba9a81))


### Performance Improvements

* **scheduler:** reuse one Intl formatter per timezone ([506c13b](https://github.com/TheGoatedDev/mylife/commit/506c13bb3076170f95210710d3d3a5a99f2fbc1f))
