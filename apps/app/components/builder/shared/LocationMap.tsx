"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { icon, map, marker, tileLayer, type LatLng, type Map, type Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import markerImage from "leaflet/dist/images/marker-icon.png";
import markerImageRetina from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import type { LocationAnswer } from "@formly/shared/types/form-schema";
import { Button } from "@/components/ui/button";

const pinIcon = icon({
  iconUrl: markerImage.src,
  iconRetinaUrl: markerImageRetina.src,
  shadowUrl: markerShadow.src,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  shadowSize: [41, 41],
  shadowAnchor: [12, 41],
});

interface LocationMapProps {
  value?: LocationAnswer;
  focusLocation?: LocationAnswer;
  onSelect: (location: LocationAnswer) => void;
}

export default function LocationMap({ value, focusLocation, onSelect }: LocationMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map>(null);
  const pinRef = useRef<Marker>(null);
  const initialLocation = useEffectEvent(() => value);
  const selectPoint = useEffectEvent(({ lat, lng }: LatLng) => {
    onSelect({ latitude: lat, longitude: lng });
  });

  useEffect(() => {
    if (!container.current) return;
    const location = initialLocation();
    const instance = map(container.current, { scrollWheelZoom: false });
    if (location) {
      instance.setView([location.latitude, location.longitude], 17);
    } else {
      instance.setView([20, 0], 2);
    }
    tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(instance);
    instance.on("click", (event) => selectPoint(event.latlng.wrap()));
    const resize = new ResizeObserver(() => instance.invalidateSize({ pan: false }));
    resize.observe(container.current);
    mapRef.current = instance;

    return () => {
      resize.disconnect();
      instance.remove();
      mapRef.current = null;
      pinRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (focusLocation) {
      mapRef.current?.setView([focusLocation.latitude, focusLocation.longitude], 17);
    }
  }, [focusLocation]);

  useEffect(() => {
    const instance = mapRef.current;
    if (!instance) return;
    if (!value) {
      pinRef.current?.remove();
      pinRef.current = null;
      return;
    }

    // Keep the marker on the visible copy of the map when panning across the date line.
    const longitude = value.longitude + 360 * Math.round((instance.getCenter().lng - value.longitude) / 360);
    if (pinRef.current) {
      pinRef.current.setLatLng([value.latitude, longitude]);
      return;
    }
    const pin = marker([value.latitude, longitude], {
      icon: pinIcon,
      draggable: true,
      title: "Selected location",
      alt: "Selected location",
    });
    pin.on("dragend", () => selectPoint(pin.getLatLng().wrap()));
    pinRef.current = pin.addTo(instance);
  }, [value]);

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">Tap the map or drag the pin to refine your location.</p>
      <div ref={container} role="region" aria-label="Location map" className="isolate h-64 w-full rounded-md border bg-muted" />
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => {
          const center = mapRef.current?.getCenter().wrap();
          if (center) onSelect({ latitude: center.lat, longitude: center.lng });
        }}
      >
        Place pin at map center
      </Button>
    </div>
  );
}
