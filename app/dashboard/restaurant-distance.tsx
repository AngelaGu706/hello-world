"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MapPin, X } from "lucide-react";
import { formatDistance, haversineMiles, isCoordinates, walkingDirectionsUrl } from "@/utils/distance";
import type { VerifiedRestaurant } from "@/utils/restaurant-location";
import { useLocation } from "./location-provider";

// Mounted only while a distance origin is selected, so turning it off discards place results too.
function EnabledDistance({ generationId, compact }: { generationId: string; compact: boolean }) {
    const { origin } = useLocation();
    const [restaurant, setRestaurant] = useState<VerifiedRestaurant | null>(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [attempt, setAttempt] = useState(0);
    const detailsRef = useRef<HTMLDialogElement>(null);
    const detailsTitleId = useId();
    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            try {
                const response = await fetch("/api/restaurant-location", {
                    method: "POST", headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ generationId }), cache: "no-store",
                    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
                });
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || "Couldn’t check distance.");
                if (data.restaurant !== null && !isCoordinates(data.restaurant)) throw new Error("Couldn’t verify this restaurant’s location.");
                if (!controller.signal.aborted) {
                    setRestaurant(data.restaurant);
                }
            } catch (error) {
                if (!controller.signal.aborted) setError(error instanceof Error && error.name !== "TimeoutError" ? error.message : "Distance lookup took too long. Please try again.");
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }
        // Defer one task so React development remounts do not trigger duplicate lookups.
        const start = setTimeout(() => { void load(); }, 0);
        return () => { clearTimeout(start); controller.abort(); };
    }, [generationId, attempt]);

    if (!origin) return null;
    return <div className={`restaurant-distance${compact ? " is-compact" : ""}`}>
        {loading ? <p role="status">Checking distance…</p> : restaurant ? <>
            <button type="button" className="distance-trigger" aria-haspopup="dialog"
                aria-controls={`${detailsTitleId}-dialog`} onClick={() => detailsRef.current?.showModal()}>
                <span className="distance-value">{!compact && <MapPin size={14} aria-hidden="true" />}{formatDistance(haversineMiles(origin.coordinates, restaurant))} · straight line</span>
                <span className={compact ? "sr-only" : "distance-detail-toggle"}>Distance details</span>
            </button>
            <a className="walking-directions" href={walkingDirectionsUrl(origin.coordinates, restaurant)}
                target="_blank" rel="noopener noreferrer" aria-label={`Walking directions to ${restaurant.address} (opens in Google Maps)`}
                title={`From the ${origin.name} area center · Opens in Google Maps`}>Walking directions ↗</a>
            <dialog ref={detailsRef} id={`${detailsTitleId}-dialog`} className="distance-dialog" aria-labelledby={detailsTitleId}
                onClick={event => {
                    if (event.target !== event.currentTarget) return;
                    const rect = event.currentTarget.getBoundingClientRect();
                    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) detailsRef.current?.close();
                }}>
                <div className="distance-dialog-header">
                    <h3 id={detailsTitleId}>Distance details</h3>
                    <button type="button" className="distance-dialog-close" aria-label="Close distance details" onClick={() => detailsRef.current?.close()}><X size={18} aria-hidden="true" /></button>
                </div>
                <p className="distance-dialog-value">{formatDistance(haversineMiles(origin.coordinates, restaurant))}</p>
                <div className="distance-detail-body">
                <p>From the approximate {origin.name} area center.</p>
                <p>Straight-line distance, not walking distance.</p>
                <p className="distance-address">{restaurant.address}</p>
                <p><a href={walkingDirectionsUrl(origin.coordinates, restaurant)} target="_blank" rel="noopener noreferrer">Walking directions in Google Maps ↗</a></p>
                <p className="distance-source"><a href={restaurant.sourceUrl} target="_blank" rel="noopener noreferrer">NYC Open Data</a>{restaurant.sourceDate && ` · Updated ${restaurant.sourceDate}`}</p>
                <p><a href="/terms">About distances</a></p>
                </div>
            </dialog>
        </> : <p className="distance-unavailable" role="status">Distance unavailable{error && <> · <button type="button" className="location-off" title={error} onClick={() => { setError(""); setLoading(true); setAttempt(value => value + 1); }}>Retry</button></>}</p>}
    </div>;
}

export default function RestaurantDistance({ generationId, compact = false }: { generationId: string; compact?: boolean }) {
    const { origin } = useLocation();
    return origin ? <EnabledDistance key={generationId} generationId={generationId} compact={compact} /> : null;
}
