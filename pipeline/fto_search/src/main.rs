// Every way to do a whole FTO top (three corners and their triangles) in at most 2 * DEPTH face turns.
//
// A whole top leaves all twelve edges and the three corners below at home. So an alg X = A then B undone, where A and B are
// words of at most DEPTH turns that take those fifteen pieces to the same places. The pieces are all different, so their
// places fit exactly in 62 bits: no pair is missed and none is confused. List all words, sort them by those bits, and look at
// every pair that agrees: play X on the full puzzle and keep it when it does one of the wanted tops.
//
// The list does not fit in memory at DEPTH 8 and more, so it is made in PASSES: each pass keeps the words whose bits fall
// into its share. A pass is finished by itself and written out, so a stopped run goes on where it was: use a new folder
// whenever tables.txt has changed.
//
// Usage: fto_search <tables.txt> <out folder> <depth> <passes> <threads> [seconds] [first pass] [passes to do]
use std::arch::x86_64::*;
use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering::Relaxed};
use std::sync::Mutex;
use std::time::Instant;

const BUCKETS: usize = 256;

struct Tables {
    names: Vec<String>,
    opposite: Vec<usize>,
    go: Vec<[u8; 72]>,
    edge: Vec<[u8; 16]>,
    corner: Vec<Vec<u16>>, // a move on the three low corners, as one number below 24^3
    start: u16,
    solved: [u8; 72],
    want: HashMap<[u8; 72], usize>,
}

fn read(path: &str) -> Tables {
    let text = fs::read_to_string(path).expect("tables.txt");
    let (mut names, mut opposite, mut go, mut edge, mut single, mut low) = (vec![], vec![], vec![], vec![], vec![], vec![]);
    let (mut solved, mut want) = ([0u8; 72], HashMap::new());
    for line in text.lines() {
        let mut w = line.split_whitespace();
        let kind = w.next().unwrap();
        if kind == "moves" { names = w.map(String::from).collect(); continue; }
        let n: Vec<usize> = w.map(|x| x.parse().unwrap()).collect();
        let full = |n: &Vec<usize>| { let mut a = [0u8; 72]; assert_eq!(n.len(), 72); for i in 0..72 { a[i] = n[i] as u8; } a };
        match kind {
            "opposite" => opposite = n,
            "go" => go.push(full(&n)),
            "edge" => { let mut a = [0u8; 16]; for i in 0..12 { a[i] = n[i] as u8; } for i in 12..16 { a[i] = i as u8; } edge.push(a); }
            "corner" => single.push(n),
            "low" => low = n,
            "solved" => solved = full(&n),
            "want" => { let k = want.len(); want.insert(full(&n), k); }
            _ => panic!("{kind}"),
        }
    }
    assert_eq!((names.len(), go.len(), edge.len(), single.len(), low.len()), (16, 16, 16, 16, 3));
    assert!(!want.is_empty() && solved.iter().all(|&c| c > 0));
    let corner = single.iter().map(|t| (0..13824usize).map(|v| ((t[v / 576] * 24 + t[v / 24 % 24]) * 24 + t[v % 24]) as u16).collect()).collect();
    Tables { names, opposite, go, edge, corner, start: ((low[0] * 24 + low[1]) * 24 + low[2]) as u16, solved, want }
}

/// The places of the fifteen pieces: 4 bits for each edge, 14 for the corners.
#[inline(always)]
unsafe fn key(e: __m128i, c: u16) -> u64 {
    // two edges into one byte, then the lowest six bytes
    let pairs = _mm_maddubs_epi16(e, _mm_set1_epi16(0x1001));
    let packed = _mm_packus_epi16(pairs, _mm_setzero_si128());
    (_mm_cvtsi128_si64(packed) as u64 & 0xffff_ffff_ffff) | (c as u64) << 48
}
#[inline(always)]
fn mix(k: u64) -> u64 { let x = (k ^ k >> 31).wrapping_mul(0x9e37_79b9_7f4a_7c15); x ^ x >> 32 }

/// A word is 4 bits for each turn, the first turn highest, below a leading 1.
struct Walk<'a> { t: &'a Tables, depth: usize, passes: u64, pass: u64, out: Vec<Vec<(u64, u64)>>, nodes: u64 }
impl Walk<'_> {
    #[inline(always)]
    unsafe fn keep(&mut self, e: __m128i, c: u16, word: u64) {
        self.nodes += 1;
        let k = key(e, c);
        let h = mix(k);
        if (h >> 32) * self.passes >> 32 == self.pass { self.out[(h & (BUCKETS as u64 - 1)) as usize].push((k, word)); }
    }
    /// All words that go on from here. Of two opposite faces only one order is tried, since they do not touch each other.
    unsafe fn go(&mut self, e: __m128i, c: u16, word: u64, len: usize, last: usize) {
        self.keep(e, c, word);
        if len == self.depth { return; }
        for f in 0..8 {
            if last < 8 && (f == last || f == self.t.opposite[last] && f < last) { continue; }
            for m in [2 * f, 2 * f + 1] {
                let e1 = _mm_shuffle_epi8(e, _mm_loadu_si128(self.t.edge[m].as_ptr() as *const __m128i));
                self.go(e1, self.t.corner[m][c as usize], word << 4 | m as u64, len + 1, f);
            }
        }
    }
}

fn turns(word: u64) -> Vec<u8> {
    let n = (63 - word.leading_zeros()) / 4;
    (0..n).rev().map(|i| (word >> (4 * i) & 15) as u8).collect()
}
/// Whether a turn at the end of one half and one at the end of the other are of the same face, with at most its opposite between.
fn meets(t: &Tables, a: &[u8], b: &[u8]) -> bool {
    let face = |w: &[u8], i: usize| if w.len() >= i { Some(w[w.len() - i] as usize / 2) } else { None };
    let (Some(p), Some(q)) = (face(a, 1), face(b, 1)) else { return false };
    p == q || t.opposite[p] == q && (face(a, 2) == Some(q) || face(b, 2) == Some(p))
}
fn length(word: u64) -> u32 { (63 - word.leading_zeros()) / 4 }

fn main() {
    let a: Vec<String> = std::env::args().collect();
    if a.len() < 6 { eprintln!("fto_search <tables> <out> <depth> <passes> <threads> [seconds] [first pass] [passes to do]"); std::process::exit(2); }
    let num = |i: usize, or: u64| a.get(i).map_or(or, |x| x.parse().expect("a number"));
    let (t, out, depth, passes, threads) = (read(&a[1]), a[2].clone(), num(3, 6) as usize, num(4, 1), num(5, 4) as usize);
    let (limit, from) = (num(6, 600), num(7, 0));
    let to = (from + num(8, passes)).min(passes);
    assert!(depth <= 14 && passes > 0 && threads > 0);
    fs::create_dir_all(&out).unwrap();
    let begun = Instant::now();
    // the hard stop: whatever hangs, the program is gone soon after its time is up
    std::thread::spawn(move || { std::thread::sleep(std::time::Duration::from_secs(limit + 60)); eprintln!("hard stop"); std::process::exit(3); });

    // the work is cut at the first two turns
    let mut starts: Vec<(Vec<usize>, bool)> = vec![(vec![], false)];
    for f in 0..8 { for m in [2 * f, 2 * f + 1] {
        starts.push((vec![m], false));
        if depth >= 2 { for g in 0..8 { if g == f || g == t.opposite[f] && g < f { continue; } for n in [2 * g, 2 * g + 1] { starts.push((vec![m, n], true)); } } }
    } }
    for pass in from..to {
        let file = format!("{out}/d{depth}-p{passes}-{pass}.txt");
        if fs::metadata(&file).is_ok() { println!("pass {pass}: done before"); continue; }
        if begun.elapsed().as_secs() >= limit { println!("time is up before pass {pass}"); std::process::exit(4); }
        let at = Instant::now();
        let next = AtomicUsize::new(0);
        let lists: Mutex<Vec<Vec<Vec<(u64, u64)>>>> = Mutex::new(vec![]);
        let nodes = AtomicU64::new(0);
        std::thread::scope(|s| for _ in 0..threads { s.spawn(|| {
            let mut w = Walk { t: &t, depth, passes, pass, out: (0..BUCKETS).map(|_| vec![]).collect(), nodes: 0 };
            loop {
                let i = next.fetch_add(1, Relaxed);
                if i >= starts.len() { break; }
                let (path, on) = &starts[i];
                unsafe {
                    let mut e = _mm_setr_epi8(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 0, 0, 0);
                    let (mut c, mut word) = (t.start, 1u64);
                    for &m in path { e = _mm_shuffle_epi8(e, _mm_loadu_si128(t.edge[m].as_ptr() as *const __m128i)); c = t.corner[m][c as usize]; word = word << 4 | m as u64; }
                    if *on { w.go(e, c, word, path.len(), path[1] / 2); } else { w.keep(e, c, word); }
                }
            }
            nodes.fetch_add(w.nodes, Relaxed);
            lists.lock().unwrap().push(w.out);
        }); });
        let listed = at.elapsed();
        let lists: Vec<Vec<Mutex<Vec<(u64, u64)>>>> = lists.into_inner().unwrap().into_iter().map(|l| l.into_iter().map(Mutex::new).collect()).collect();
        let next = AtomicUsize::new(0);
        let (kept, pairs, wide) = (AtomicU64::new(0), AtomicU64::new(0), AtomicU64::new(0));
        let hits: Mutex<Vec<(usize, u32, Vec<u8>)>> = Mutex::new(vec![]);
        let late = AtomicBool::new(false);
        std::thread::scope(|s| for _ in 0..threads { s.spawn(|| {
            let mut mine = vec![];
            loop {
                let b = next.fetch_add(1, Relaxed);
                if b >= BUCKETS { break; }
                if begun.elapsed().as_secs() > limit + 30 { late.store(true, Relaxed); break; }
                let mut all: Vec<(u64, u64)> = Vec::with_capacity(lists.iter().map(|l| l[b].lock().unwrap().len()).sum());
                for l in &lists { all.append(&mut std::mem::take(&mut *l[b].lock().unwrap())); }
                kept.fetch_add(all.len() as u64, Relaxed);
                all.sort_unstable();
                let mut i = 0;
                while i < all.len() {
                    let mut j = i + 1;
                    while j < all.len() && all[j].0 == all[i].0 { j += 1; }
                    if j - i > 1 {
                        wide.fetch_max((j - i) as u64, Relaxed);
                        // the full puzzle after each word of the group
                        let ends: Vec<(Vec<u8>, [u8; 72])> = all[i..j].iter().map(|&(_, w)| {
                            let m = turns(w); let mut p = [0u8; 72]; for k in 0..72 { p[k] = k as u8; }           // where each sticker is
                            for &x in &m { for k in 0..72 { p[k] = t.go[x as usize][p[k] as usize]; } }
                            (m, p)
                        }).collect();
                        for x in 0..ends.len() { for y in 0..ends.len() {
                            // B then A undone does the top that A then B undone makes. An alg is cut in its middle only, and one
                            // that could be written shorter is met as that shorter one.
                            if x == y || !(ends[y].0.len() == ends[x].0.len() || ends[y].0.len() == ends[x].0.len() + 1) || meets(&t, &ends[x].0, &ends[y].0) { continue; }
                            // A then B undone: a sticker that A takes to where B takes sticker k comes home to k
                            let mut back = [0u8; 72]; for k in 0..72 { back[ends[y].1[k] as usize] = k as u8; }
                            let mut top = [0u8; 72]; for k in 0..72 { top[back[ends[x].1[k] as usize] as usize] = t.solved[k]; }
                            if let Some(&n) = t.want.get(&top) {
                                let mut alg = ends[y].0.clone(); alg.extend(ends[x].0.iter().rev().map(|m| m ^ 1));
                                mine.push((n, length(all[i + x].1) + length(all[i + y].1), alg));
                            }
                        } }
                        pairs.fetch_add(((j - i) * (j - i - 1)) as u64, Relaxed);
                    }
                    i = j;
                }
            }
            hits.lock().unwrap().append(&mut mine);
        }); });
        if late.load(Relaxed) { println!("time is up inside pass {pass}, nothing written for it"); std::process::exit(4); }
        let mut hits = hits.into_inner().unwrap();
        hits.sort(); hits.dedup();
        let part = format!("{file}.part");
        let mut f = std::io::BufWriter::new(fs::File::create(&part).unwrap());
        for (n, len, alg) in &hits { writeln!(f, "{n} {len} {}", alg.iter().map(|&m| t.names[m as usize].as_str()).collect::<Vec<_>>().join(" ")).unwrap(); }
        f.flush().unwrap(); drop(f);
        fs::rename(&part, &file).unwrap();                        // a file with this name is always a whole pass
        println!("pass {pass}/{passes}: {} words, {} kept, listed {:.1}s, {} pairs (widest group {}), {} algs, {:.1}s", nodes.load(Relaxed), kept.load(Relaxed), listed.as_secs_f64(), pairs.load(Relaxed), wide.load(Relaxed), hits.len(), at.elapsed().as_secs_f64());
    }
    println!("all passes done in {:.1}s", begun.elapsed().as_secs_f64());
}
