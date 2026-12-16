import type { Repository } from "./data/repository";
import { CanvasScreen } from "./ui/CanvasScreen";
import { ErrorBanner } from "./ui/ErrorBanner";
import { HomeScreen } from "./ui/HomeScreen";
import { SettingsScreen } from "./ui/SettingsScreen";
import { PwaPrompts } from "./pwa/PwaPrompts";
import { TodayScreen } from "./ui/TodayScreen";
import { useRoute } from "./ui/useRoute";

export function App({ repo }: { repo: Repository }) {
  return (
    <>
      <Screens repo={repo} />
      <PwaPrompts />
    </>
  );
}

function Screens({ repo }: { repo: Repository }) {
  const route = useRoute();
  const screen =
    route.name === "map" ? <CanvasScreen repo={repo} mapId={route.id} /> :
    route.name === "settings" ? <SettingsScreen repo={repo} /> :
    route.name === "today" ? <TodayScreen repo={repo} /> :
    <HomeScreen repo={repo} />;
  return <><ErrorBanner />{screen}</>;
}
