# Compare retained Degree Distribution results

Open **Algorithms → Analysis history** in the active project. Use the existing search, backend and origin filters to find retained results. In **Compare Degree Distribution results**, choose two different records in **Result A** and **Result B**. Completion time and local record ID identify each option. **Clear comparison** clears both choices and leaves the filters and ordinary inspected result in place.

Only visible, completed CPU Degree Distribution results belonging to the active project are eligible. The table displays the recorded vertex count, minimum incidence degree, maximum incidence degree and mean incidence degree, including zeros and the stored precision. Degree counts the hyperedges containing a vertex. Each result also shows its completion time, full local record ID, recorded preview status and origin.

The digest indicator compares the two stored analysis-input SHA-256 values. **Match** and **Differ** describe those values. **Unavailable** indicates a missing or malformed digest. Imported results remain **Imported / unverified**, including when their stored digests match. A digest match gives no assurance of authorship, execution or equivalence to the current graph, and grants no action authority.

Choices live only in the mounted panel. Switching projects, reloading, losing ready history or changing any eligible visible ID-and-digest pair clears both choices, even when neither selected record was affected. Equivalent filter edits and record reordering preserve the pair. Comparison sends no requests, accesses no storage and runs no analysis. Existing rerun and destructive actions remain separate and require their usual review.

The comparison shows the supplied read-only historical snapshot. A second tab can change stored results before refreshed records reach this panel. While a last-known snapshot is supplied as ready, those rows can remain visible beside the existing workspace stale warning. Updated inputs trigger the selection rules immediately. When history leaves ready, the comparison closes and clears both choices.

Immediate cross-tab revocation, other analysis families, live graph comparisons, numerical differences, rankings, recalculated histograms, per-vertex joins, pinning, annotations and portability or model changes are outside this feature.
