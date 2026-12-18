import React from "react";
import Animated, { FadeIn } from "react-native-reanimated";

import type { Resource } from "../../data/resource";
import { ErrorState, LoadingState } from "./states";

interface AsyncViewProps<T> {
  resource: Resource<T>;
  /** Rendered when no data source is connected. */
  unavailable: React.ReactNode;
  children: (data: T) => React.ReactNode;
}

/** Smoothly renders the appropriate UI for each resource state. */
export function AsyncView<T>({
  resource,
  unavailable,
  children,
}: AsyncViewProps<T>) {
  let content: React.ReactNode;

  switch (resource.status) {
    case "unavailable":
      content = unavailable;
      break;

    case "loading":
      content = <LoadingState />;
      break;

    case "error":
      content = <ErrorState onRetry={resource.retry} />;
      break;

    case "ready":
      content = children(resource.data);
      break;

    default:
      return null;
  }

  return (
    <Animated.View
      key={resource.status}
      entering={FadeIn.duration(260)}
      style={{ flex: 1 }}
    >
      {content}
    </Animated.View>
  );
}