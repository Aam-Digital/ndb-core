import { last, Observable, of, ReplaySubject } from "rxjs";
import { catchError, concatMap, share } from "rxjs/operators";

export class ObservableQueue {
  private jobQueue: Observable<any> = of(undefined);

  add<T>(obs: Observable<T>): Observable<T> {
    const newJob = this.jobQueue.pipe(
      concatMap(() => obs),
      // every added job subscribes to the previous ones again: they must replay their outcome.
      // `shareReplay` would run a failed job again, because it resets on errors
      share({
        connector: () => new ReplaySubject<T>(),
        resetOnError: false,
        resetOnComplete: false,
        resetOnRefCountZero: false,
      }),
    );
    this.jobQueue = newJob.pipe(
      last(),
      catchError(() => of(undefined)),
    );
    return newJob;
  }
}
