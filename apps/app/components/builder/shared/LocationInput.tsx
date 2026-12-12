"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { LocateFixed } from "lucide-react";
import type { LocationAnswer } from "@formly/shared/types/form-schema";
import { Button } from "@/components/ui/button";

const LocationMap = dynamic(() => import("./LocationMap"), {
  ssr: false,
  loading: () => <p role="status" className="h-64 rounded-md border bg-muted p-4 text-sm">Loading map…</p>,
});

interface LocationInputProps {
  label: string;
  value?: LocationAnswer;
  onChange?: (value: LocationAnswer | undefined) => void;
  disabled?: boolean;
}

export function LocationInput({ label, value, onChange, disabled }: LocationInputProps) {
  const [deviceLocation, setDeviceLocation] = useState<LocationAnswer>();
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState("");
  const requestId = useRef(0);

  useEffect(() => () => { requestId.current += 1; }, []);

  function selectLocation(location?: LocationAnswer) {
    requestId.current += 1;
    setLocating(false);
    setMessage("");
    onChange?.(location);
  }

  function useCurrentLocation() {
    if (!window.isSecureContext || !navigator.geolocation) {
      setMessage("Device location is unavailable. Choose a point on the map.");
      return;
    }

    const id = ++requestId.current;
    setLocating(true);
    setMessage("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (requestId.current !== id) return;
        const location = { latitude: coords.latitude, longitude: coords.longitude };
        selectLocation(location);
        setDeviceLocation(location);
      },
      (error) => {
        if (requestId.current !== id) return;
        setLocating(false);
        setMessage(error.code === 1
          ? "Location permission was denied. Choose a point on the map."
          : "Couldn’t get your location. Try again or choose a point on the map.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return (
    <div role="group" aria-label={label} className="space-y-2">
      <Button type="button" variant="outline" size="sm" disabled={disabled || locating} onClick={useCurrentLocation}>
        <LocateFixed aria-hidden />
        {locating ? "Getting location…" : "Use my location"}
      </Button>
      {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
      {!disabled && (
        <LocationMap value={value} focusLocation={deviceLocation} onSelect={selectLocation} />
      )}
      {value && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p aria-live="polite" className="text-sm text-muted-foreground">
            Latitude {value.latitude.toFixed(6)}, longitude {value.longitude.toFixed(6)}
          </p>
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => selectLocation()}>
            Clear location
          </Button>
        </div>
      )}
    </div>
  );
}
