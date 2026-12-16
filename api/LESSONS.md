# Rust lessons: building the BrickMaze TD API

You build the backend in `api/` yourself, one lesson at a time. Each lesson ends in something that runs. Claude teaches and reviews; you type the code.

The first real data the API holds comes straight from the game:

- the player profile (`PlayerProfile` in `web/app/game/domain/types.ts`, saved today by `web/app/game/services/profileRepository.ts` through `web/app/composables/useProfile.ts`)
- the match result (`MatchEndResult`, sent by `recordMatchEnd` in `web/app/composables/useArenaMatch.ts` when a match ends)

Work happens on the branch `worktree-rust-lessons`. Never merge it to `main` until you are sure.

## The plan

| # | Lesson | What runs at the end |
|---|--------|----------------------|
| 1 | Cargo, the crate layout, structs and enums. Model one match result in Rust. | `cargo run` prints a match result you built. |
| 2 | Ownership and borrowing in plain words. Functions that read a profile (`&`), change it (`&mut`) or take it (move). Port a small slice of `applyMatchProgression`. | `cargo test` passes your first `#[test]`. |
| 3 | Errors: `Result`, `?`, `thiserror` for your own error type, `anyhow` in `main`. Parse a difficulty string and refuse `"easy"`. | `cargo run` fails politely on bad input, works on good input. |
| 4 | Async and tokio, then an axum "hello" route with `tracing` logs. | `curl localhost:3000/health` answers `ok`. |
| 5 | serde JSON in and out. `POST /matches` takes the same JSON the game sends (camelCase) and answers with JSON. | `curl -X POST` with a match result gets JSON back. |
| 6 | sqlx with SQLite and migrations. One table for profiles, one for matches. App state that holds the pool, passed with `State`. | A row lands in `brickmaze.db` and you can see it with `sqlite3`. |
| 7 | Real endpoints: save and load a profile (`PUT`/`GET /profiles/{id}`), record a match, then `GET /leaderboard`. | A curl script walks the whole flow. |
| 8 | Tests for the HTTP layer with `tower::ServiceExt::oneshot` and an in-memory SQLite. | `cargo test` covers every route. |
| 9 | Config from env (`dotenvy`), CORS for the Netlify origin, and a multi-stage Dockerfile that runs as a non-root user. | `docker run` serves the API locally. |
| 10 | Deploy on Coolify behind its proxy only (no published ports; see the Sept 2026 VPS incident). Decide SQLite on a volume or Postgres. Then, with your green light, swap `profileRepository.ts` to call the API. | The live game saves a profile to your server. |

Most crates you need are already in `Cargo.toml`: axum, tokio, serde, sqlx (SQLite and Postgres), tower-http, tracing, uuid, chrono, anyhow, thiserror, dotenvy. `tower` and `http-body-util` are dev-dependencies, ready for lesson 8.

## Lesson notes

Each finished lesson gets a short note below: what we learned, the exercise, and the gotchas.
