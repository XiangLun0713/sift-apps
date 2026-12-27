//! A long list of repositories is searched in parts, and this puts the answers together.

use super::s;
use serde_json::{Value, json};

/// The best search of every part comes first, and in it the newest PR.
pub fn side_by_side(mut parts: Vec<Vec<Value>>) -> Vec<Value> {
    if parts.len() < 2 {
        return parts.pop().unwrap_or_default();
    }
    let most = parts.iter().map(Vec::len).max().unwrap_or(0);
    (0..most)
        .map(|i| {
            let mut all: Vec<Value> = (parts.iter_mut())
                .filter_map(|p| p.get_mut(i)?["nodes"].as_array_mut())
                .flat_map(std::mem::take)
                .collect();
            all.sort_by(|a, b| s(&b["updatedAt"]).cmp(s(&a["updatedAt"])));
            json!({ "nodes": all })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_parts_of_a_long_list_are_put_together_by_how_new_a_pr_is() {
        let page = |all: &[(u64, &str)]| {
            let nodes: Vec<Value> = (all.iter())
                .map(|(n, at)| json!({ "number": n, "updatedAt": at }))
                .collect();
            json!({ "nodes": nodes })
        };
        let one = vec![
            page(&[(1, "2026-01-05"), (2, "2026-01-02")]),
            page(&[(3, "2026-01-09")]),
        ];
        let two = vec![page(&[(4, "2026-01-03")])];
        let got: Vec<Vec<u64>> = (side_by_side(vec![one.clone(), two]).iter())
            .map(|p| {
                let nodes = p["nodes"].as_array().unwrap().iter();
                nodes.filter_map(|n| n["number"].as_u64()).collect()
            })
            .collect();
        assert_eq!(got, [vec![1, 4, 2], vec![3]]);
        assert_eq!(side_by_side(vec![one.clone()]), one);
        assert!(side_by_side(vec![]).is_empty());
    }
}
