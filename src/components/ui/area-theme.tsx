"use client";

import { useEffect } from "react";

export function AreaTheme() {
  useEffect(() => {
    const area = new URLSearchParams(window.location.search).get("area");
    try {
      if (area === "our-team" || area === "opponent-teams") sessionStorage.setItem("ecosystem-area", area);
      const cookieArea = document.cookie.split("; ").find((cookie) => cookie.startsWith("ecosystem-area="))?.split("=")[1];
      const selected = area === "our-team" || area === "opponent-teams" ? area : cookieArea || sessionStorage.getItem("ecosystem-area");
      document.documentElement.dataset.area = selected === "our-team" ? "our-team" : "opponent-teams";
      if (selected === "our-team" || selected === "opponent-teams") sessionStorage.setItem("ecosystem-area", selected);
    } catch {
      document.documentElement.dataset.area = area === "our-team" ? "our-team" : "opponent-teams";
    }
  }, []);
  return null;
}
