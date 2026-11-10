# review-memory Specification

## Purpose
Schedule covered intervals on a fixed `[1, 3, 7, 21, 60]`-day ladder and order review sessions due-first.
## Requirements
### Requirement: Interval ladder

The system SHALL schedule a covered interval with a fixed ladder of `[1, 3, 7, 21, 60]` days. A new record SHALL start at step 0 with a due date one day out. A repeat covering SHALL advance one rung. The terminal rung SHALL be retained with a 60-day interval and the `retained` state.

#### Scenario: First covering is due tomorrow
- **WHEN** a slide is covered and no memory record exists for its interval
- **THEN** the record is inserted at step 0 with `dueAt = now + 1 day` and `reps = 1`

#### Scenario: Repeat covering advances the ladder
- **WHEN** a slide whose record is at step 0 is covered again
- **THEN** the record moves to step 1 with `dueAt = now + 3 days` and state `learning`

#### Scenario: Terminal rung is retained
- **WHEN** a record at the last rung is covered again
- **THEN** it stays at the last rung, remains `retained`, and is due 60 days out

### Requirement: Memory identity

Memory SHALL be keyed by `(feedId, assetId, start, end)` so that the learning history survives build regeneration.

#### Scenario: Rebuild keeps history
- **WHEN** a feed is rebuilt and a slide covers the same source interval
- **THEN** the existing memory record is read and advanced rather than duplicated

### Requirement: Skip defers without advancing

A skip on a slide that has a memory record SHALL defer it one day and keep its rung. A skip on a slide with no record SHALL write nothing.

#### Scenario: Skipped due slide defers
- **WHEN** a due slide is skipped
- **THEN** `dueAt` becomes `now + 1 day`, `step` is unchanged, and `reps` is unchanged

#### Scenario: Skip before any covering
- **WHEN** a slide with no memory record is skipped
- **THEN** no memory row is created

### Requirement: Review session ordering

`GET /session?mode=review&feedId=` SHALL return only slides from a ready build of that feed, ordered due entries by `dueAt` ascending, then the remaining uncovered slides after the last covered ordinal. It SHALL NOT create or mutate builds.

#### Scenario: Due slides come first
- **WHEN** a feed has two due records and ten ready slides
- **THEN** the response lists the two due slides first in `dueAt` order, followed by the resume tail

#### Scenario: Session due count is scoped
- **WHEN** a feed has due records that match no slide in the chosen build
- **THEN** the response `due` counts only those due records matched to returned slides

#### Scenario: Review does not mutate builds
- **WHEN** a review session is requested
- **THEN** the builds and slides rows are unchanged

### Requirement: Feed due count

`GET /feeds/:id` SHALL include `dueCount`, the number of memory records for the feed with `dueAt <= now`.

#### Scenario: Feed row exposes due count
- **WHEN** a feed has one due record and one future record
- **THEN** `dueCount` is 1

