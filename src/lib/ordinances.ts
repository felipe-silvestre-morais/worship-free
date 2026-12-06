// Ready-made pictures and verses for communion (the Lord's Supper) and baptism slides.
// The photos are in public/ordinances/ (from Wikimedia Commons; authors and licences in CREDITS.md there).
// When one is picked it is copied into the media store, so it goes into backups like any other picture.

import type { MessageKey } from "../i18n/core";
import type { OrdinanceItem, SlidePicture } from "./types";

export interface OrdinancePicture {
  id: string;
  file: string;
  /** For the tooltip and screen readers. */
  description: string;
  /** Author and licence, shown with the picture. */
  credit: string;
}

export interface OrdinanceVerse {
  ref: string;
  text: string;
}

export interface OrdinanceSet {
  defaultTitle: MessageKey;
  pictures: OrdinancePicture[];
  /** World English Bible (public domain), so churches can show them freely. */
  verses: OrdinanceVerse[];
  /** How a picked picture sits on the slide, until the person changes it. */
  pictureLook: Partial<SlidePicture>;
}

export const ORDINANCES: Record<OrdinanceItem["kind"], OrdinanceSet> = {
  communion: {
    defaultTitle: "communion.defaultTitle",
    pictureLook: { position: "background", fit: "cover", dim: 0.55 },
    pictures: [
      { id: "cups-passed", file: "communion-cups-passed.jpg", description: "A tray of little cups passed along the pews", credit: "Tish Madesh, CC BY-SA 4.0" },
    ],
    verses: [
      {
        ref: "1 Corinthians 11:23–24",
        text: "The Lord Jesus on the night in which he was betrayed took bread. When he had given thanks, he broke it and said, “Take, eat. This is my body, which is broken for you. Do this in memory of me.”",
      },
      {
        ref: "1 Corinthians 11:25",
        text: "In the same way he also took the cup after supper, saying, “This cup is the new covenant in my blood. Do this, as often as you drink, in memory of me.”",
      },
      { ref: "1 Corinthians 11:26", text: "For as often as you eat this bread and drink this cup, you proclaim the Lord’s death until he comes." },
      {
        ref: "1 Corinthians 10:16",
        text: "The cup of blessing which we bless, isn’t it a sharing of the blood of Christ? The bread which we break, isn’t it a sharing of the body of Christ?",
      },
      {
        ref: "John 6:35",
        text: "Jesus said to them, “I am the bread of life. Whoever comes to me will not be hungry, and whoever believes in me will never be thirsty.”",
      },
    ],
  },
  baptism: {
    defaultTitle: "baptism.defaultTitle",
    pictureLook: { position: "background", fit: "cover", dim: 0.5 },
    pictures: [
      { id: "lake", file: "baptism-lake.jpg", description: "A baptism in a lake", credit: "U.S. Army, Jon Soles, public domain" },
    ],
    verses: [
      {
        ref: "Romans 6:4",
        text: "We were buried therefore with him through baptism to death, that just like Christ was raised from the dead through the glory of the Father, so we also might walk in newness of life.",
      },
      {
        ref: "Matthew 28:19–20",
        text: "Go and make disciples of all nations, baptizing them in the name of the Father and of the Son and of the Holy Spirit, teaching them to observe all things that I commanded you. Behold, I am with you always, even to the end of the age.",
      },
      {
        ref: "Acts 2:38",
        text: "Peter said to them, “Repent and be baptized, everyone of you, in the name of Jesus Christ for the forgiveness of sins, and you will receive the gift of the Holy Spirit.”",
      },
      { ref: "Galatians 3:27", text: "For as many of you as were baptized into Christ have put on Christ." },
      {
        ref: "Colossians 2:12",
        text: "Having been buried with him in baptism, in which you were also raised with him through faith in the working of God, who raised him from the dead.",
      },
      {
        ref: "2 Corinthians 5:17",
        text: "Therefore if anyone is in Christ, he is a new creation. The old things have passed away. Behold, all things have become new.",
      },
    ],
  },
};

/** Address of a picture that ships with the app, in the browser and in the desktop app. */
export function ordinancePictureUrl(picture: OrdinancePicture): string {
  return `${import.meta.env.BASE_URL ?? "/"}ordinances/${picture.file}`;
}
