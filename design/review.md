# Design review

## Choice: B, the inline ledger

A is a card in X's right sidebar. B is a ledger inside the profile, above the tabs. B wins because it shows at every
width (X hides the sidebar on narrow windows), sits beside the follower count it explains, and has room for the four
stage columns, which can be read downwards. Its cost: posts start lower on the page. "Hide" folds it to one line.

## Round 1

| | Score | Reason |
|---|---|---|
| Layout | 8 | "6mo, old" ran out of its column. "Hide" was closer to the filters than they were to each other. |
| Type | 9 | X's own sizes and weights. Three levels only. |
| Colour | 9 | One accent, used for the dots and the mark. |
| Motion | 9 | Hover and press only, as planned for something used many times a day. |
| Detail | 7 | At 390 px, "Pre-seed" ran into "Seed". In settings, web addresses broke in the middle of a word. |

## Round 2

Wider Seen and Pre-seed columns, even header gaps, "Hide" at the far edge, a wider Source column.

| | Score | Reason |
|---|---|---|
| Layout | 9 | Columns line up and nothing overflows, checked in the browser test at 1200 and 390 px. On live X the panel fills the column edge to edge. |
| Type | 9 | On live X it picks up X's own font and looks native. |
| Colour | 9 | Fits light, dim and dark on the test pages, and dark on live X. |
| Motion | 9 | No change. |
| Detail | 8 | On a follower list, the status line is at the top, so it scrolls out of sight while you read. |

Average 8.8, just under the target of 9. The next fix is to keep the list status in view while scrolling.

## Round 3

On a follower list, the status line now moves to the bottom of the column when it scrolls out of sight. The page does not
move. Checked in the browser test on both layouts, not on live X. Detail goes from 8 to 9, so the average is 9.
