import type {
    AuthEvent,
    ExpenseEvent,
    PaymentEvent,
    GroupEvent,
    FriendEvent,
    SettingsEvent,
    ReportEvent,
    ErrorEvent,
    FeatureEvent,
} from './types';
import { analyticsManager } from './instance';
import { trackEvent } from './track';

export class AuthTracker {
    static login(method: 'email' | 'oauth' = 'email', provider?: 'google'): void {
        const event: AuthEvent = {
            category: 'Auth',
            action: 'login',
            method,
            provider,
        };
        analyticsManager.trackEvent(event);
    }

    static logout(): void {
        const event: AuthEvent = {
            category: 'Auth',
            action: 'logout',
        };
        analyticsManager.trackEvent(event);
    }

    static register(method: 'email' | 'oauth' = 'email'): void {
        const event: AuthEvent = {
            category: 'Auth',
            action: 'register',
            method,
        };
        analyticsManager.trackEvent(event);
    }
}

export class ExpenseTracker {
    static created(data: {
        amount: number;
        currency: string;
        splitMethod: 'equal' | 'percentage' | 'exact' | 'shares';
        participantCount: number;
        hasReceipt: boolean;
        context: 'group' | 'friend';
    }): void {
        const event: ExpenseEvent = {
            category: 'Expense',
            action: 'created',
            ...data,
        };
        analyticsManager.trackEvent(event);
    }

    static edited(data: {
        amount?: number;
        currency?: string;
        splitMethod?: 'equal' | 'percentage' | 'exact' | 'shares';
        participantCount?: number;
    }): void {
        const event: ExpenseEvent = {
            category: 'Expense',
            action: 'edited',
            ...data,
        };
        analyticsManager.trackEvent(event);
    }

    static deleted(): void {
        const event: ExpenseEvent = {
            category: 'Expense',
            action: 'deleted',
        };
        analyticsManager.trackEvent(event);
    }

    static settled(data: { amount: number; currency: string }): void {
        const event: ExpenseEvent = {
            category: 'Expense',
            action: 'settled',
            ...data,
        };
        analyticsManager.trackEvent(event);
    }
}

export class PaymentTracker {
    static recorded(data: {
        amount: number;
        currency: string;
        paymentMethod: string;
        hasProof: boolean;
        context: 'group' | 'friend';
    }): void {
        const event: PaymentEvent = {
            category: 'Payment',
            action: 'recorded',
            ...data,
        };
        analyticsManager.trackEvent(event);
    }

    static edited(data: {
        amount?: number;
        currency?: string;
        paymentMethod?: string;
    }): void {
        const event: PaymentEvent = {
            category: 'Payment',
            action: 'edited',
            ...data,
        };
        analyticsManager.trackEvent(event);
    }

    static deleted(): void {
        const event: PaymentEvent = {
            category: 'Payment',
            action: 'deleted',
        };
        analyticsManager.trackEvent(event);
    }
}

export class ErrorTracker {
    static boundaryCaught(data: {
        errorName: string;
        errorMessage: string;
        componentStack?: string;
    }): void {
        const event: ErrorEvent = {
            category: 'Error',
            action: 'boundary_caught',
            errorName: data.errorName,
            errorMessage: data.errorMessage.substring(0, 100),
            componentStack: data.componentStack?.substring(0, 100),
        };
        analyticsManager.trackEvent(event);
        // The message stays out of the journey: it can quote what the person typed
        trackEvent({ eventName: 'error_boundary_caught', errorCode: data.errorName });
    }

    static apiError(data: {
        endpoint: string;
        statusCode?: number;
        errorMessage?: string;
    }): void {
        const event: ErrorEvent = {
            category: 'Error',
            action: 'api_error',
            endpoint: data.endpoint,
            statusCode: data.statusCode,
            errorMessage: data.errorMessage?.substring(0, 100),
        };
        analyticsManager.trackEvent(event);
    }

    static validationError(data: { errorName: string; errorMessage: string }): void {
        const event: ErrorEvent = {
            category: 'Error',
            action: 'validation_error',
            errorName: data.errorName,
            errorMessage: data.errorMessage.substring(0, 100),
        };
        analyticsManager.trackEvent(event);
    }
}

