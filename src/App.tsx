import type { Repository } from "./data/repository";
import { MapScreen } from "./ui/MapScreen";
import { ErrorBanner } from "./ui/ErrorBanner";
import { HomeScreen } from "./ui/HomeScreen";
import { SettingsScreen } from "./ui/SettingsScreen";
import { PwaPrompts } from "./pwa/PwaPrompts";
import { GoalStatsScreen } from "./ui/GoalStatsScreen";
import { StatisticsScreen } from "./ui/StatisticsScreen";
import { CalendarScreen } from "./ui/CalendarScreen";
import { TodayScreen } from "./ui/TodayScreen";
import { TabBar } from "./ui/TabBar";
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
    route.name === "map" ? <MapScreen repo={repo} mapId={route.id} /> :
    route.name === "settings" ? <SettingsScreen repo={repo} /> :
    route.name === "today" ? <TodayScreen repo={repo} /> :
    route.name === "calendar" ? <CalendarScreen repo={repo} /> :
    route.name === "stats" ? <StatisticsScreen repo={repo} /> :
    route.name === "statsGoal" ? <GoalStatsScreen repo={repo} goalId={route.id} /> :
    <HomeScreen repo={repo} />;
  return <><ErrorBanner />{screen}{route.name !== "map" && <TabBar route={route} />}</>;
}
