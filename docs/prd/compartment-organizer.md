# G53 · Compartment organizer / 分格盒子

| | |
|---|---|
| Status | Mechanical joints implemented · 24 G53 tests passing · physical fit pending |
| Author | Codex |
| Created | 2026-12-19 |
| Target product | Beam Studio desktop and web |
| Owner area | Generators / Projects |
| Related code | `packages/core/src/web/app/components/Generators/Projects/{Workshop/storage.ts,parts.ts,types.ts,build.ts,form.ts}` |

## Summary
Cut a tabletop organizer for fasteners, earrings and rings from one sheet. Start with a covered jewelry tray or an open fastener bin. Preserve measured stock and fit when changing presets. Choose a regular grid, wide left pocket or deep back row. An optional lift-off dust cover locates with four keyed feet and an engraved rosette.

## Background & current state
Under the directory above, Workshop/storage.ts defines a swivel box and standalone dividers. Neither combines a shell with a fitted grid. types.ts defines the Project and Builder contracts. build.ts validates via form.ts before building.

## Goals & non-goals
Show useful clear dimensions before cutting. Supply full-size profiles and an assembled pose. All parts locate mechanically before glue. Square the tray, bond the base to all four walls and glue the feet only to the lid. Let glue cure fully before loading. Support the base when carrying. The cover does not lock or prevent tiny parts from moving between compartments when tilted.

## Scenarios
1. Sort bolts and washers on a 300 × 210 mm bed.
2. Make room for a bracelet beside pairs of earrings and add a removable dust cover.
3. Change stock and tune slot clearance, recover from an overly dense grid.

## Acceptance criteria
1. Open G53 in Projects. The default six pockets, four walls, base and crossing strips must preview and import at scale. The 300 × 210 mm sheet must fit the defaults with either cover choice.
2. Select the wide pocket or deep row and a lid. Check clear dimensions against the assembled preview. The featured span has double the clear size of a regular span. The lid rests on the rim with locating pads inside, clear of the dividers.
3. Increase column count and reduce width until a clear span falls below 10 mm. Show a field error and prevent insertion. Restore dimensions and verify insertion works. Changing fit alone changes slot width and preserves pocket pitch. A single row or column still keys both divider ends through the walls. Reject a single undivided cavity.

4. Dry-fit the grid, then engage both side panels and close the front and rear. Each corner has interleaving fingers. Every divider has two through tenons and every wall has two floor tabs. Seat the completed frame on the floor. Check that the cover feet locate in keyed mortises with positive clearance on all four walls and above all dividers.

## Must not change
None within this module. New files only under Models/organizer. Shared registration and editor changes belong to the companion integration plan. Existing G09 and G10 outputs stay unchanged.

## Design
Use two base keys per wall, alternating finger joints at each corner, half-lapped dividers with both ends captured in closed mortises and four upright locating feet tenoned through the cover. The front and rear engage both the column tenons and side fingers in one motion. Side panels engage the row tenons first. Insert the joined frame vertically into floor recesses. Keep the cover removable. Provide a decorative engraving option, finger access and flat packing without scaling.

Apply the signed slot allowance to each female width relative to its male mate, keeping pitch unchanged. Closed mortises adjust both dimensions. Open recesses follow measured stock at their bearing shoulder. Nominal interference is expected with a negative allowance. Test on scrap. Without other compensation, slot-to-stock play is allowance plus one measured kerf. A cut tab in a cut recess gains two kerfs across its width. Keep locating feet within the 10 mm minimum pocket width, and allow clearance even on the shortest walls.

## Data contracts
Export project from catalog.ts and build from build.ts. Dimensions are nominal mm. Return closed contours and parts.ts poses, with each cut assigned exactly once. Reject impossible dimensions before emitting geometry.

## Performance and packaging
Bound row and column counts. Reuse Paper.js and project helpers. No remote assets or machine actions.

## Rollout
Integrate with the new model projects and verify preview, import and Assembly Lab before release.

## Open decisions
1. ~~Locking lid~~ 2026-12-19. Use a removable dust cover for stationary storage.

## Risks & follow-ups
Material variation, kerf and glue thickness require physical verification. A tight slot may need sanding. Keep the box upright.

## Test plan
1. Check default bed fit, cut separation, path closure and part ownership. Inspect assembled wall and floor alignment.
2. Exercise each layout with and without a cover, comparing divider positions and pad clearance to expected dimensions.
3. Check minimum spans, fractional stock, clearance endpoints and invalid-to-valid recovery. Dry-fit a sample and inspect lid seating and grid stability on hardware when available.

4. Measure paired tabs, mortises, half-laps, pocket clearance and all corner shoulders from the profiles. Check positive and negative allowances and fractional stock. Inspect the cover engraving against all cuts.
