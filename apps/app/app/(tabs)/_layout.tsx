import { Tabs } from "expo-router";
import { color, type } from "@reels/ui";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.ink,
        tabBarInactiveTintColor: color.muted,
        tabBarLabelStyle: { fontSize: type.label, fontWeight: "500" },
        tabBarIconStyle: { display: "none" },
        tabBarItemStyle: { paddingTop: 6 },
        tabBarStyle: {
          backgroundColor: color.paper,
          borderTopColor: color.hairline,
          borderTopWidth: 1,
          elevation: 0,
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Feeds" }} />
      <Tabs.Screen name="media" options={{ title: "Media" }} />
    </Tabs>
  );
}
