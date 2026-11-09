import { ulid } from "ulid";

declare const brand: unique symbol;

type Brand<T, B extends string> = T & { readonly [brand]: B };

export type AssetId = Brand<string, "AssetId">;
export type FeedId = Brand<string, "FeedId">;
export type BuildId = Brand<string, "BuildId">;
export type SlideId = Brand<string, "SlideId">;

const mint = <T extends string>(): Brand<string, T> => ulid() as Brand<string, T>;

export const newAssetId = (): AssetId => mint<"AssetId">();
export const newFeedId = (): FeedId => mint<"FeedId">();
export const newBuildId = (): BuildId => mint<"BuildId">();
export const newSlideId = (): SlideId => mint<"SlideId">();

export const asAssetId = (value: string): AssetId => value as AssetId;
export const asFeedId = (value: string): FeedId => value as FeedId;
export const asBuildId = (value: string): BuildId => value as BuildId;
export const asSlideId = (value: string): SlideId => value as SlideId;
