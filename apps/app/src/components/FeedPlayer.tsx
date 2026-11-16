import { forwardRef, useCallback, useImperativeHandle, useRef, useState } from "react";
import { FlatList, StyleSheet, useWindowDimensions } from "react-native";
import { reel } from "@reels/ui";
import type { Slide } from "@/api";
import { SlideView } from "@/components/SlideView";

type ViewToken = { index?: number | null };

export type FeedPlayerHandle = {
  next: () => void;
};

type FeedPlayerProps = {
  slides: Slide[];
  height: number;
  initialIndex?: number;
  paused: boolean;
  muted: boolean;
  onActiveChange: (index: number) => void;
  onCovered: (slide: Slide) => void;
  onProgress: (fraction: number) => void;
};

export const FeedPlayer = forwardRef<FeedPlayerHandle, FeedPlayerProps>(function FeedPlayer(
  {
    slides,
    height,
    initialIndex = 0,
    paused,
    muted,
    onActiveChange,
    onCovered,
    onProgress,
  }: FeedPlayerProps,
  ref,
) {
  const { width } = useWindowDimensions();
  const [active, setActive] = useState(initialIndex);
  const listRef = useRef<FlatList<Slide>>(null);
  const activeChange = useRef(onActiveChange);
  activeChange.current = onActiveChange;

  useImperativeHandle(
    ref,
    () => ({
      next: () => {
        const next = Math.min(active + 1, slides.length - 1);
        listRef.current?.scrollToOffset({ offset: next * height, animated: true });
      },
    }),
    [active, height, slides.length],
  );

  const onViewable = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      const index = viewableItems[0]?.index;
      if (typeof index === "number" && index !== active) {
        setActive(index);
        activeChange.current(index);
      }
    },
  ).current;

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 60 }).current;
  const covered = useCallback((slide: Slide) => onCovered(slide), [onCovered]);

  return (
    <FlatList
      ref={listRef}
      data={slides}
      keyExtractor={(slide) => slide.id}
      pagingEnabled
      showsVerticalScrollIndicator={false}
      decelerationRate="fast"
      snapToInterval={height}
      snapToAlignment="start"
      disableIntervalMomentum
      bounces={false}
      overScrollMode="never"
      getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
      onViewableItemsChanged={onViewable}
      viewabilityConfig={viewabilityConfig}
      windowSize={3}
      initialNumToRender={2}
      maxToRenderPerBatch={2}
      extraData={`${active}|${paused}|${muted}`}
      renderItem={({ item, index }) => (
        <SlideView
          slide={item}
          active={index === active}
          preload={index === active + 1}
          width={width}
          height={height}
          paused={paused}
          muted={muted}
          onCovered={() => covered(item)}
          onProgress={(fraction) => {
            if (index === active) onProgress(fraction);
          }}
        />
      )}
      style={styles.list}
    />
  );
});

const styles = StyleSheet.create({
  list: {
    flex: 1,
    backgroundColor: reel.background,
  },
});
