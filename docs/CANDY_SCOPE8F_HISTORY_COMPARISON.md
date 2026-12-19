# Compare retained analysis results

Open **Algorithms > Analysis history** in the active project. Select **Degree Distribution** (the default) or **Connected Components** in the Comparison algorithm radio group, then select two different visible retained results in Result A and Result B. Choose Clear comparison to clear the pair while leaving the family, ordinary inspected result and filters in place.

## Connected Components

The comparator shows each recorded component count and up to twelve recorded component sizes, in that record's saved array order. A record with more than twelve components shows the omitted count. A valid count of zero has no component sizes. The two lists are independent descriptions of the retained results. Equal sizes or list positions do not establish component correspondence. Component IDs, colors and membership lists are excluded from comparison.

The existing CPU algorithm groups reachable vertices of the hyperedge membership two-section. Its input represents vertices included in memberships. A singleton hyperedge can contribute a singleton component. The comparator describes stored Hypergraph or DynamicHypergraph snapshots with their explicitly recorded type and preview status; it does not infer temporal changes, split/merge lineage or graph equality from those snapshots.

Each side shows its exact local record identity, completion time, recorded preview status, and Local or Imported / unverified provenance. Recorded input digest Match and Differ compare the two saved byte identities. Unavailable covers missing or malformed recorded digests. A digest match conveys no authentication of authorship, execution or current graph equivalence and grants no action authority.

Only completed, eligible CPU records of the chosen family in the active ready project and current filtered result set can be compared. The Connected Components view checks the existing record and payload identities, bounded plain data, component count, IDs, member sizes and the serialized membership-to-component mapping for internal consistency. An internally inconsistent record is ineligible for comparison and remains available to the existing ordinary historical inspection according to the previous policy. Internal consistency does not prove the actual connectivity or execution correctness of the graph. Imported arrays are displayed in saved order and remain unverified.

## Selection and authority

Choosing a different family clears both selections. Switching back does not recover the previous pair. Project change, reload or remount defaults to Degree Distribution and an empty pair. Non-ready history and any change to the chosen family's visible eligible ID/digest set clear both choices before the next committed view, including an addition, removal or same-ID replacement. Equivalent filters, reordering or changes to irrelevant inactive-family or ineligible records preserve the pair when the eligible set itself is unchanged. Ambiguous duplicate IDs are excluded.

The comparison displays the supplied last-known ready historical snapshot, which may remain visible with the existing workspace stale warning until refreshed records or a non-ready status arrive. The comparator performs no additional reads or polling. Existing explicit Run, rerun, deletion, confirmation and portability controls remain separate and retain their normal authority checks. Comparison does not access storage, run analysis, modify the graph or contact a model or Runtime. It never persists selection.

Native radio controls remain available when history is unavailable. The comparison status announces unavailable or cleared choices. Result selectors, clear control and semantic table headers retain the existing focus behavior. Degree Distribution continues to present the recorded count and incidence-degree statistics with the Scope 8E semantics.

General differences, percentages, derived totals or extrema, rankings, histograms, membership joins, correspondence, saved comparisons and further CPU/native families remain outside Scope 8F.
