#!/usr/bin/env python3
"""
Hybrid 3-stem audio mix for "Kenapa Pesawat Bisa Terbang?" (48 kHz stereo WAV).
Combines Gemini TTS narration (vo), real CC0 Freesound foley + custom NumPy/SciPy
physical-modeling DSP (fx), and living stereo sky/wind-tunnel ambience (amb).
"""

import json
import os
import sys
import numpy as np

sys.path.insert(0, os.path.abspath("scripts"))
from dsp import (
    SR,
    add,
    bp,
    brown,
    bus,
    compress,
    duck,
    env_ar,
    env_exp,
    fade,
    hp,
    limit,
    load_wav,
    lp,
    make_rng,
    modal,
    noise,
    norm,
    pink,
    room,
    samples,
    saturate,
    save_wav,
    stereo_wide,
    sweep,
    swept_bp,
    time_axis,
)

LEAD_IN = 0.35


def safe_load(path, mono=True, pitch=1.0):
    if not os.path.exists(path):
        return None
    sig = load_wav(path, mono=mono, pitch=pitch)
    return sig


def brass_click(rng, pitch=1.0, dur=0.18):
    exc = hp(noise(0.012, rng), 1800) * env_exp(0.012, 0.0025)
    modes = [
        (1180 * pitch, 0.045, 1.0),
        (2640 * pitch, 0.028, 0.65),
        (4350 * pitch, 0.016, 0.35),
    ]
    return fade(norm(modal(exc, modes, tail_sec=dur)), 0.001, 0.02)


def louver_wipe_sound(rng, direction=1):
    """7-slat brass & cardstock wind-tunnel shutter sweep."""
    dur = 0.96
    out = np.zeros(samples(dur), dtype=np.float64)
    # Papery air sweep
    f_curve = (420, 1550) if direction > 0 else (1550, 420)
    air = swept_bp(pink(dur, rng), f_curve, bw_ratio=0.45) * env_ar(dur, 0.22, 0.35)
    out += norm(air) * 0.62
    # Staggered mechanical brass slat latches
    for i in range(7):
        at = int((0.06 + i * 0.075) * SR)
        cl = brass_click(rng, pitch=rng.uniform(0.92, 1.12) * (1.0 + i * 0.025), dur=0.14)
        n = min(len(cl), len(out) - at)
        if n > 0:
            out[at : at + n] += cl[:n] * 0.42
    # Layer CC0 air whoosh if present
    w = safe_load("assets/sfx/air_whoosh.wav", mono=True, pitch=0.88 if direction > 0 else 1.06)
    if w is not None:
        w = fade(norm(hp(w, 120)), 0.02, 0.08)
        at = int(0.18 * SR)
        n = min(len(w), len(out) - at)
        if n > 0:
            out[at : at + n] += w[:n] * 0.48
    return fade(norm(out), 0.01, 0.04)


def build_event_sound(ev, rng):
    etype = ev["type"]
    p_jit = float(rng.uniform(0.94, 1.06))

    if etype == "title_in":
        s = safe_load("assets/sfx/paper_slide.wav", mono=True, pitch=0.95)
        bed = swept_bp(pink(0.75, rng), (380, 960), bw_ratio=0.4) * env_ar(0.75, 0.14, 0.42)
        out = norm(bed) * 0.55
        if s is not None:
            s = fade(norm(hp(s[: samples(0.75)], 140)), 0.02, 0.08)
            out[: len(s)] += s * 0.55
        return fade(norm(out), 0.01, 0.04)

    if etype == "weight_stamp":
        # Heavy 300-ton grounded thump + brass scale detent
        dur = 0.85
        t = time_axis(dur)
        sub = sweep(96.0 * np.exp(-t * 4.2) + 34.0) * env_exp(dur, 0.19)
        paper_thud = lp(brown(0.28, rng), 320) * env_exp(0.28, 0.065)
        out = np.zeros(samples(dur), dtype=np.float64)
        out += norm(sub) * 0.82
        out[: len(paper_thud)] += norm(paper_thud) * 0.52
        cl = brass_click(rng, pitch=0.78, dur=0.22)
        out[: len(cl)] += cl * 0.35
        return fade(norm(saturate(out, 1.4)), 0.002, 0.06)

    if etype == "paper_tick":
        s = safe_load("assets/sfx/paper_stroke.wav", mono=True, pitch=p_jit)
        if s is not None:
            seg = s[: samples(0.65)]
            return fade(norm(hp(seg, 160)), 0.02, 0.08)
        return brass_click(rng, pitch=1.15)

    if etype == "air_tease":
        dur = 1.4
        air = swept_bp(pink(dur, rng), (260, 740), bw_ratio=0.42) * env_ar(dur, 0.45, 0.55)
        return fade(norm(air), 0.03, 0.10)

    if etype == "engine_rev":
        dur = 2.4
        t = time_axis(dur)
        f = 135.0 + 185.0 * (t / dur) ** 1.4
        whine = (sweep(f) * 0.45 + sweep(f * 2.02) * 0.20) * env_ar(dur, 0.5, 0.7)
        rush = swept_bp(brown(dur, rng), (180, 620), bw_ratio=0.5) * env_ar(dur, 0.4, 0.8)
        return fade(norm(whine * 0.42 + norm(rush) * 0.72), 0.04, 0.15)

    if etype == "jet_spool":
        # Real CC0 Jet Engine layered with sculpted turbine harmonic lift
        dur = 5.8
        out = np.zeros(samples(dur), dtype=np.float64)
        cc0 = safe_load("assets/sfx/jet_engine.wav", mono=True, pitch=1.02)
        if cc0 is not None:
            seg = cc0[: samples(dur)]
            seg = fade(norm(hp(seg, 70)), 0.35, 0.65)
            out[: len(seg)] += seg * 0.78
        t = time_axis(dur)
        f = 240.0 + 340.0 * np.clip(t / 4.2, 0.0, 1.0) ** 1.2
        turbine = (sweep(f) * 0.35 + sweep(f * 1.98) * 0.16) * env_ar(dur, 0.8, 1.1)
        out += norm(turbine) * 0.26
        return fade(norm(out), 0.08, 0.25)

    if etype == "thrust_arrow":
        dur = 0.68
        w = safe_load("assets/sfx/paper_stroke.wav", mono=True, pitch=1.08)
        air = swept_bp(pink(dur, rng), (450, 1320), bw_ratio=0.38) * env_ar(dur, 0.08, 0.35)
        out = norm(air) * 0.62
        if w is not None:
            seg = fade(norm(hp(w[: samples(dur)], 150)), 0.01, 0.06)
            out[: len(seg)] += seg * 0.55
        cl = brass_click(rng, pitch=1.05)
        out[: len(cl)] += cl * 0.32
        return fade(norm(out), 0.005, 0.04)

    if etype == "air_rush_build":
        dur = 2.9
        w = safe_load("assets/sfx/deep_whoosh.wav", mono=True, pitch=1.05)
        bed = swept_bp(pink(dur, rng), (300, 1180), bw_ratio=0.45) * env_ar(dur, 0.85, 0.75)
        out = norm(bed) * 0.72
        if w is not None:
            seg = fade(norm(hp(w[: samples(dur)], 90)), 0.15, 0.35)
            out[: len(seg)] += seg * 0.52
        return fade(norm(out), 0.05, 0.15)

    if etype == "louver_wipe_in":
        return louver_wipe_sound(rng, direction=1)

    if etype == "louver_wipe_out":
        return louver_wipe_sound(rng, direction=-1)

    if etype == "layer_peel":
        # Tactile 350gsm paper/aluminum slide along brass pins
        dur = 1.45
        out = np.zeros(samples(dur), dtype=np.float64)
        s = safe_load("assets/sfx/paper_slide.wav", mono=True, pitch=0.88)
        if s is not None:
            seg = fade(norm(hp(s[: samples(dur)], 120)), 0.03, 0.12)
            out[: len(seg)] += seg * 0.78
        glide = swept_bp(pink(dur, rng), (520, 1480), bw_ratio=0.32) * env_ar(dur, 0.18, 0.55)
        out += norm(glide) * 0.45
        stop_cl = brass_click(rng, pitch=0.92, dur=0.18)
        at = int(1.05 * SR)
        out[at : at + len(stop_cl)] += stop_cl * 0.38
        return fade(norm(out), 0.01, 0.06)

    if etype == "camber_trace":
        dur = 1.15
        out = np.zeros(samples(dur), dtype=np.float64)
        s = safe_load("assets/sfx/paper_stroke.wav", mono=True, pitch=1.12)
        if s is not None:
            seg = fade(norm(hp(s[: samples(dur)], 180)), 0.02, 0.10)
            out[: len(seg)] += seg * 0.65
        t = time_axis(dur)
        shimmer = sweep(520.0 + 260.0 * np.sin(np.pi * t / dur)) * env_ar(dur, 0.2, 0.5)
        out += norm(shimmer) * 0.32
        return fade(norm(out), 0.01, 0.05)

    if etype == "aoa_tilt":
        # Mechanical geared brass wing mount tilting smoothly
        dur = 1.35
        out = np.zeros(samples(dur), dtype=np.float64)
        whir = swept_bp(brown(dur, rng), (210, 420), bw_ratio=0.35) * env_ar(dur, 0.15, 0.45)
        out += norm(whir) * 0.48
        for i in range(5):
            at = int((0.08 + i * 0.19) * SR)
            cl = brass_click(rng, pitch=0.95 + i * 0.06, dur=0.14)
            n = min(len(cl), len(out) - at)
            if n > 0:
                out[at : at + n] += cl[:n] * 0.52
        return fade(norm(out), 0.01, 0.05)

    if etype == "protractor_tick":
        # Crisp calibrated brass lock double-tick
        dur = 0.42
        out = np.zeros(samples(dur), dtype=np.float64)
        c1 = brass_click(rng, pitch=1.28, dur=0.18)
        c2 = brass_click(rng, pitch=1.52, dur=0.22)
        out[: len(c1)] += c1 * 0.85
        at = int(0.11 * SR)
        out[at : at + len(c2)] += c2 * 0.65
        return fade(norm(out), 0.002, 0.04)

    if etype == "wind_tunnel_rise":
        dur = 2.6
        air = swept_bp(pink(dur, rng), (240, 880), bw_ratio=0.48) * env_ar(dur, 0.9, 0.7)
        hum = sweep(110.0 + 35.0 * np.linspace(0, 1, samples(dur))) * env_ar(dur, 0.7, 0.8)
        return fade(norm(norm(air) * 0.78 + norm(hum) * 0.25), 0.06, 0.18)

    if etype == "downwash_surge":
        # Sculpted downward air-deflection rush + CC0 deep whoosh
        dur = 2.2
        out = np.zeros(samples(dur), dtype=np.float64)
        w = safe_load("assets/sfx/deep_whoosh.wav", mono=True, pitch=0.86)
        if w is not None:
            seg = fade(norm(hp(w[: samples(dur)], 65)), 0.08, 0.35)
            out[: len(seg)] += seg * 0.74
        rush = swept_bp(brown(dur, rng) * 0.6 + pink(dur, rng) * 0.4, (980, 230), bw_ratio=0.42) * env_ar(dur, 0.18, 0.95)
        out += norm(rush) * 0.68
        return fade(norm(out), 0.02, 0.12)

    if etype == "reaction_lift":
        # Buoyant upward harmonic reaction swell + delicate brass spring ping
        dur = 1.9
        t = time_axis(dur)
        f = 185.0 + 185.0 * (1.0 - np.exp(-t * 2.1))
        tone = (sweep(f) * 0.55 + sweep(f * 1.5) * 0.28) * env_ar(dur, 0.25, 0.95)
        air = swept_bp(pink(dur, rng), (380, 1380), bw_ratio=0.38) * env_ar(dur, 0.22, 0.85)
        out = norm(tone) * 0.52 + norm(air) * 0.64
        ping = brass_click(rng, pitch=1.35, dur=0.25)
        out[: len(ping)] += ping * 0.30
        return fade(norm(out), 0.015, 0.10)

    if etype == "upper_accel":
        dur = 1.65
        air = swept_bp(pink(dur, rng), (620, 2150), bw_ratio=0.34) * env_ar(dur, 0.28, 0.75)
        return fade(norm(air), 0.02, 0.08)

    if etype == "gauge_low":
        # Pneumatic low-pressure drop hiss + delicate glass-brass needle tick
        dur = 0.75
        out = np.zeros(samples(dur), dtype=np.float64)
        hiss = swept_bp(pink(dur, rng), (2200, 900), bw_ratio=0.30) * env_ar(dur, 0.04, 0.45)
        out += norm(hiss) * 0.56
        cl = brass_click(rng, pitch=1.42, dur=0.22)
        out[: len(cl)] += cl * 0.75
        return fade(norm(out), 0.002, 0.05)

    if etype == "gauge_high":
        # Warm dense high-pressure puff + deeper brass needle detent
        dur = 0.78
        out = np.zeros(samples(dur), dtype=np.float64)
        puff = swept_bp(brown(dur, rng) * 0.6 + pink(dur, rng) * 0.4, (320, 760), bw_ratio=0.38) * env_ar(dur, 0.05, 0.45)
        out += norm(puff) * 0.64
        cl = brass_click(rng, pitch=0.88, dur=0.24)
        out[: len(cl)] += cl * 0.74
        return fade(norm(out), 0.002, 0.05)

    if etype == "flap_deploy":
        # Trailing-edge flap servo whir + mechanical brass lock
        dur = 1.35
        out = np.zeros(samples(dur), dtype=np.float64)
        t = time_axis(dur)
        servo = (sweep(260 - 70 * (t / dur)) * 0.4 + swept_bp(pink(dur, rng), (520, 310), 0.35) * 0.7) * env_ar(dur, 0.08, 0.35)
        out += norm(servo) * 0.65
        cl1 = brass_click(rng, pitch=0.92, dur=0.16)
        cl2 = brass_click(rng, pitch=1.18, dur=0.22)
        out[: len(cl1)] += cl1 * 0.45
        at = int(1.02 * SR)
        out[at : at + len(cl2)] += cl2 * 0.68
        return fade(norm(out), 0.005, 0.05)

    if etype == "breath_pause":
        # Soft papery anticipation hush (deliberate quiet tension cue right before liftoff)
        dur = 0.55
        hush = bp(pink(dur, rng), 260, 720) * env_ar(dur, 0.15, 0.25)
        return fade(norm(hush) * 0.28, 0.04, 0.08)

    if etype == "lift_surpass":
        dur = 1.3
        t = time_axis(dur)
        rise = sweep(196.0 + 196.0 * (t / dur) ** 1.3) * env_ar(dur, 0.2, 0.5)
        air = swept_bp(pink(dur, rng), (380, 1450), bw_ratio=0.40) * env_ar(dur, 0.2, 0.5)
        return fade(norm(norm(rise) * 0.45 + norm(air) * 0.68), 0.02, 0.08)

    if etype == "liftoff_punch":
        # Hero airborne release: sub-bass buoyancy swell + CC0 whoosh + gear oleo unweight
        dur = 2.4
        out = np.zeros(samples(dur), dtype=np.float64)
        t = time_axis(dur)
        sub = sweep(52.0 + 58.0 * np.clip(t / 0.85, 0.0, 1.0)) * env_ar(dur, 0.06, 1.45)
        out += norm(sub) * 0.68
        w = safe_load("assets/sfx/deep_whoosh.wav", mono=True, pitch=1.08)
        if w is not None:
            seg = fade(norm(hp(w[: samples(dur)], 65)), 0.04, 0.45)
            out[: len(seg)] += seg * 0.72
        air = swept_bp(pink(dur, rng), (350, 1650), bw_ratio=0.45) * env_ar(dur, 0.15, 1.2)
        out += norm(air) * 0.56
        return fade(norm(saturate(out, 1.25)), 0.008, 0.15)

    if etype == "gear_retract":
        dur = 1.1
        out = np.zeros(samples(dur), dtype=np.float64)
        whir = swept_bp(brown(dur, rng), (190, 460), bw_ratio=0.35) * env_ar(dur, 0.1, 0.35)
        out += norm(whir) * 0.52
        cl = brass_click(rng, pitch=0.82, dur=0.22)
        at = int(0.76 * SR)
        out[at : at + len(cl)] += cl * 0.78
        return fade(norm(out), 0.01, 0.06)

    if etype == "cloud_whoosh":
        # Layered cotton-paper cloud rush passing below climbing aircraft
        dur = 1.45
        out = np.zeros(samples(dur), dtype=np.float64)
        w = safe_load("assets/sfx/air_whoosh.wav", mono=True, pitch=0.76)
        if w is not None:
            seg = fade(norm(hp(w, 100)), 0.02, 0.10)
            out[: len(seg)] += seg * 0.65
        s = safe_load("assets/sfx/paper_slide.wav", mono=True, pitch=0.82)
        if s is not None:
            seg2 = fade(norm(hp(s[: samples(dur)], 130)), 0.04, 0.16)
            out[: len(seg2)] += seg2 * 0.58
        air = swept_bp(pink(dur, rng), (950, 340), bw_ratio=0.45) * env_ar(dur, 0.14, 0.75)
        out += norm(air) * 0.62
        return fade(norm(out), 0.015, 0.10)

    if etype == "sky_cruise":
        dur = 2.6
        breeze = swept_bp(pink(dur, rng), (420, 780), bw_ratio=0.48) * env_ar(dur, 0.65, 1.2)
        return fade(norm(breeze), 0.05, 0.25)

    if etype == "outro_chime":
        # Warm brass museum atelier harmonic resolve (C5 + G5 + D6 gentle bell)
        dur = 2.1
        exc = lp(noise(0.014, rng), 3200) * env_exp(0.014, 0.004)
        modes = [
            (523.25, 0.78, 1.0),
            (783.99, 0.64, 0.52),
            (1174.66, 0.42, 0.22),
            (1567.98, 0.28, 0.10),
        ]
        chime = modal(exc, modes, tail_sec=dur)
        return fade(norm(chime), 0.004, 0.35)

    return None


def build_living_ambience(dur, rng):
    """
    Continuous stereo diorama soundscape:
    - Outdoor airfield / sky breeze (CC0 wind_amb.wav tiled seamlessly + warm air texture)
    - Wind-tunnel acoustic wood/brass chamber hum during S3-S4 (20.9s -> 50.3s)
    - Intentional 0.55s breathing pullback at 55.15..55.80s before liftoff!
    """
    n = samples(dur)
    t = time_axis(dur)

    # 1. Outdoor sky/airfield CC0 wind bed looped smoothly with crossfade
    wind_raw = safe_load("assets/sfx/wind_amb.wav", mono=True, pitch=1.0)
    if wind_raw is not None and len(wind_raw) > SR * 3:
        w_clean = norm(hp(wind_raw, 70))
        seg_len = len(w_clean)
        xf = int(1.2 * SR)
        outdoor_mono = np.zeros(n, dtype=np.float64)
        pos = 0
        while pos < n:
            take = min(seg_len, n - pos)
            chunk = fade(w_clean[:take], 0.8 if pos > 0 else 0.2, 0.8)
            outdoor_mono[pos : pos + take] += chunk
            pos += seg_len - xf
        outdoor_bed = stereo_wide(norm(outdoor_mono), delay_ms=14.0)
    else:
        outdoor_bed = stereo_wide(norm(bp(pink(dur, rng), 110, 980)), delay_ms=14.0)

    # Subtle continuous aircraft cabin/airframe air tone during flight S5-S6
    flight_air = stereo_wide(norm(bp(brown(dur, rng), 75, 420)), delay_ms=18.0)
    flight_env = np.clip((t - 50.5) / 3.0, 0.0, 1.0)
    outdoor_bed = outdoor_bed * 0.72 + flight_air * (0.36 * flight_env[:, None])

    # 2. Indoor wind-tunnel laboratory airflow bed (S3-S4: 20.6..50.6s with J/L overlap)
    tunnel_air = bp(pink(dur, rng) * 0.65 + brown(dur, rng) * 0.35, 130, 860)
    tunnel_hum = sweep(98.0, dur) * 0.14 + sweep(196.0, dur) * 0.06
    tunnel_bed = stereo_wide(norm(norm(tunnel_air) * 0.82 + tunnel_hum), delay_ms=9.5)

    # Smooth J/L crossfade envelopes between Outdoor and Wind-Tunnel
    in_tunnel = np.clip((t - 20.5) / 0.65, 0.0, 1.0) * (1.0 - np.clip((t - 50.0) / 0.65, 0.0, 1.0))
    # Ramp tunnel flow intensity cleanly once airflow turns on at 28.7s
    tunnel_level = 0.42 + 0.58 * np.clip((t - 28.5) / 2.2, 0.0, 1.0)
    combined = outdoor_bed * (1.0 - in_tunnel[:, None] * 0.82) + tunnel_bed * (in_tunnel * tunnel_level)[:, None]

    # 3. Deliberate breathing silence pullback right before liftoff (55.15..55.82s)
    dip_in = np.clip((t - 55.05) / 0.18, 0.0, 1.0)
    dip_out = 1.0 - np.clip((t - 55.72) / 0.22, 0.0, 1.0)
    breath_dip = 1.0 - 0.82 * (dip_in * dip_out)
    combined *= breath_dip[:, None]

    return fade(combined, 0.35, 1.65)


def main():
    ev_data = json.load(open("audio/events.json", "r", encoding="utf-8"))
    dur = float(ev_data["dur"])
    ev_list = ev_data["ev"]

    rng = make_rng(2412)
    vo, fx, amb = bus(dur), bus(dur), bus(dur)

    # 1. Narration stem (mono -> centered stereo, gently compressed for documentary clarity)
    narr = load_wav("audio/narration.wav", mono=True)
    narr = compress(hp(narr, 65.0), threshold=0.26, ratio=2.8, attack=0.005, release=0.09)
    add(vo, narr, at_sec=LEAD_IN, gain=0.96, pan=0.0)

    # 2. Event-locked hybrid foley stem
    matched = 0
    for e in ev_list:
        sig = build_event_sound(e, rng)
        if sig is not None:
            matched += 1
            gain = float(e.get("v", 1.0)) * 0.56
            pan = float(e.get("pan", rng.uniform(-0.25, 0.25)))
            add(fx, sig, at_sec=float(e["t"]), gain=gain, pan=pan)
        else:
            print(f"[WARN] Unmatched EV type: {e['type']}", file=sys.stderr)

    # Atelier wooden studio convolution glue
    fx = room(fx, size=0.36, mix=0.18, predelay=0.012, damp=0.58, seed=2412)

    # 3. Living stereo ambience smoothly ducked underneath narration
    amb_bed = build_living_ambience(dur, rng)
    amb = duck(amb_bed * 0.25, vo, amount=0.52, threshold=0.018, hold=0.22, smooth=0.18)

    mix = limit(vo + fx + amb, ceiling=0.94)
    save_wav("audio/mix.wav", mix, SR)

    db = lambda b: 20.0 * np.log10(np.sqrt(np.mean(b ** 2)) + 1e-9)
    print(f"events {matched}/{len(ev_list)} | vo {db(vo):.1f}dB | fx {db(fx):.1f}dB | amb {db(amb):.1f}dB")
    if matched < len(ev_list):
        raise SystemExit(f"Missing sound handlers for {len(ev_list) - matched} EV cues!")


if __name__ == "__main__":
    main()
