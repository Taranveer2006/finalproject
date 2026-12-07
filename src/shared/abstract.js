// Blackjack Shared - Base Helpers

// run inside an abstract constructor: preventDirectNew(new.target, Participant)
export function preventDirectNew(newTarget, AbstractClass) {
  if (newTarget !== AbstractClass) return;
  throw new TypeError(
    `${AbstractClass.name} is abstract. Extend it with a new class first.`,
  );
}

// use in an abstract method body: mustOverride(this, 'shouldHit')
export function mustOverride(instance, methodName) {
  throw new Error(
    `${instance.constructor.name} must provide its own ${methodName}() method.`,
  );
}
