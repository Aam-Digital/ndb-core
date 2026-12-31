import {
  last,
  MonoTypeOperatorFunction,
  Observable,
  of,
  ReplaySubject,
} from "rxjs";
import { catchError, concatMap, share } from "rxjs/operators";

/**
 * Run the source only once and replay its outcome to every subscriber, also if it failed.
 * (`shareReplay` would run a failed source again, because it resets on errors)
 */
export function runOnce<T>(): MonoTypeOperatorFunction<T> {
  return share({
    connector: () => new ReplaySubject<T>(),
    resetOnError: false,
    resetOnComplete: false,
    resetOnRefCountZero: false,
  });
}

export class ObservableQueue {
  private jobQueue: Observable<any> = of(undefined);

  add<T>(obs: Observable<T>): Observable<T> {
    const newJob = this.jobQueue.pipe(
      concatMap(() => obs),
      // every added job subscribes to the previous ones again: they must replay their outcome
      runOnce(),
    );
    this.jobQueue = newJob.pipe(
      last(),
      catchError(() => of(undefined)),
    );
    return newJob;
  }
}
