import type { BookingStatus, ExpenseType, FuelType, PaymentMode } from '../types/database';
import type { FareType, GstType, PaymentBillStatus } from '../lib/fare';
import type { DocType } from '../lib/homeSummary';
import type { BackupTableName } from '../lib/csvExport';

export type Language = 'en' | 'hi' | 'hinglish';
export type TabId = 'home' | 'bookings' | 'calendar' | 'bills' | 'more';

export interface TranslationBundle {
  appName: string;
  appTagline: string;
  nav: Record<TabId, string>;
  fab: {
    bookingTrigger: string;
    newBooking: string;
    addPayment: string;
    addVehicle: string;
  };
  controls: {
    primaryNavAria: string;
    themeSystem: string;
    themeLight: string;
    themeDark: string;
    switchToSystem: string;
    switchToDark: string;
    switchToLight: string;
    switchToHindi: string;
    switchToEnglish: string;
    switchToHinglish: string;
    langEnglish: string;
    langHindi: string;
    langHinglish: string;
    shortTargetLang: string;
    fullTargetLang: string;
    languageSectionLabel: string;
    themeSectionLabel: string;
  };
  common: {
    save: string;
    saving: string;
    cancel: string;
    edit: string;
    delete: string;
    close: string;
    clear: string;
    active: string;
    inactive: string;
    all: string;
    notSet: string;
    seatsUnit: string;
    filter: string;
    sort: string;
    moreActions: string;
    undo: string;
    unsavedChangesTitle: string;
    unsavedChangesDesc: string;
    discardChanges: string;
    keepEditing: string;
    updateAvailable: string;
    refreshNow: string;
  };
  pages: Record<
    TabId,
    {
      title: string;
      subtitle: string;
      emptyTitle: string;
      emptyDescription: string;
    }
  >;
  states: {
    loading: string;
    errorTitle: string;
    retry: string;
  };
  auth: {
    loginTitle: string;
    loginSubtitle: string;
    heroHeadline: string;
    heroSubtext: string;
    featureChips: {
      bookingCalendar: string;
      billPayment: string;
      safePrivate: string;
    };
    termsLink: string;
    privacyLink: string;
    termsBody: string;
    privacyBody: string;
    continueWithGoogle: string;
    redirectingToGoogle: string;
    ownerOnlyNote: string;
    checkingSession: string;
    loginFailedTitle: string;
    whatToCheckLabel: string;
    errorDetailsLabel: string;
    logout: string;
    loggingOut: string;
    configTitle: string;
    portWarning: string;
    envIssues: {
      missing_env: string;
      placeholder_env: string;
      invalid_url: string;
      secret_key_used: string;
    };
    hints: {
      redirectUriMismatch: string;
      redirectUrlBlocked: string;
      providerDisabled: string;
      googleTestUsers: string;
      signupsDisabled: string;
      invalidClient: string;
      networkOrPaused: string;
      profileTableMissing: string;
      general: string;
    };
  };
  profile: {
    title: string;
    onboardingTitle: string;
    onboardingSubtitle: string;
    editSubtitle: string;
    loading: string;
    signedInAs: string;
    requiredHint: string;
    businessSectionTitle: string;
    paymentSectionTitle: string;
    brandingSectionTitle: string;
    gstSectionTitle: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    altPhoneLabel: string;
    altPhonePlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    businessNameLabel: string;
    businessNamePlaceholder: string;
    addressLabel: string;
    addressPlaceholder: string;
    garageLocationLabel: string;
    garageLocationPlaceholder: string;
    upiIdLabel: string;
    upiIdPlaceholder: string;
    upiHint: string;
    bankDetailsLabel: string;
    bankDetailsPlaceholder: string;
    logoLabel: string;
    logoHint: string;
    signatureLabel: string;
    signatureHint: string;
    billTermsLabel: string;
    billTermsPlaceholder: string;
    gstSwitchLabel: string;
    gstSwitchOn: string;
    gstSwitchOff: string;
    gstinLabel: string;
    gstinPlaceholder: string;
    gstRateLabel: string;
    gstRatePlaceholder: string;
    gstRateHint: string;
    sacCodeLabel: string;
    sacCodePlaceholder: string;
    saveButton: string;
    savingButton: string;
    savedMessage: string;
    backToHome: string;
    validation: {
      fullNameRequired: string;
      phoneInvalid: string;
      altPhoneInvalid: string;
      emailInvalid: string;
      businessNameRequired: string;
      upiInvalid: string;
      gstRateRequired: string;
    };
  };
  media: {
    uploadPhoto: string;
    changePhoto: string;
    removePhoto: string;
    compressing: string;
    compressedBadge: string;
    savedBadge: string;
    noImage: string;
  };
  more: {
    editProfile: string;
    manageTitle: string;
    vehiclesDesc: string;
    customersDesc: string;
    routesDesc: string;
    accountsDesc: string;
    settingsDesc: string;
    preferencesTitle: string;
    accountTitle: string;
    profileLink: string;
  };
  vehicles: {
    title: string;
    subtitle: string;
    addButton: string;
    editTitle: string;
    newTitle: string;
    emptyTitle: string;
    emptyDescription: string;
    showInactive: string;
    nameLabel: string;
    namePlaceholder: string;
    regLabel: string;
    regPlaceholder: string;
    sampleImage: string;
    photoLabel: string;
    photoHint: string;
    fuelTypeLabel: string;
    fuelTypes: Record<FuelType, string>;
    seatsLabel: string;
    colorLabel: string;
    perKmLabel: string;
    basePriceLabel: string;
    insuranceLabel: string;
    pucLabel: string;
    permitLabel: string;
    documentsTitle: string;
    deactivateButton: string;
    reactivateButton: string;
    deactivateConfirm: string;
    deactivatedNote: string;
    validation: {
      nameRequired: string;
      regRequired: string;
      seatsInvalid: string;
      rateInvalid: string;
      basePriceInvalid: string;
      duplicateReg: string;
    };
  };
  customers: {
    title: string;
    subtitle: string;
    addButton: string;
    editTitle: string;
    newTitle: string;
    emptyTitle: string;
    emptyDescription: string;
    searchPlaceholder: string;
    noSearchTitle: string;
    noSearchDescription: string;
    nameLabel: string;
    namePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    addressLabel: string;
    addressPlaceholder: string;
    callButton: string;
    pendingBalance: string;
    settledLabel: string;
    refundDueLabel: string;
    bookingHistoryTitle: string;
    viewHistory: string;
    noBookingsYet: string;
    bookingsCount: string;
    totalLabel: string;
    dueLabel: string;
    statuses: Record<BookingStatus, string>;
    validation: {
      nameRequired: string;
      phoneInvalid: string;
    };
  };
  routes: {
    title: string;
    subtitle: string;
    addButton: string;
    editTitle: string;
    newTitle: string;
    emptyTitle: string;
    emptyDescription: string;
    fromLabel: string;
    fromPlaceholder: string;
    toLabel: string;
    toPlaceholder: string;
    oneWayLabel: string;
    roundTripLabel: string;
    oneWayShort: string;
    roundTripShort: string;
    deleteConfirm: string;
    validation: {
      fromRequired: string;
      toRequired: string;
      priceRequired: string;
      priceInvalid: string;
    };
  };
  bookings: {
    newButton: string;
    newTitle: string;
    editTitle: string;
    backToBookings: string;
    emptyTitle: string;
    emptyDescription: string;
    noFilterTitle: string;
    noFilterDescription: string;
    searchShort: string;
    searchPlaceholder: string;
    allStatuses: string;
    startAtLabel: string;
    endAtLabel: string;
    journeyDateLabel: string;
    returnDateLabel: string;
    bookingDateAutoLabel: string;
    tripTypeLabel: string;
    oneWayTrip: string;
    roundTripLabel: string;
    gstinOptionalLabel: string;
    gstinPlaceholder: string;
    customerPhoneSuggestHint: string;
    selectVehicleTitle: string;
    freeVehiclesHint: string;
    noFreeVehicles: string;
    busyVehiclesTitle: string;
    busyReasonPrefix: string;
    noActiveVehiclesLink: string;
    customerSectionTitle: string;
    existingCustomerTab: string;
    newCustomerTab: string;
    chooseCustomerPlaceholder: string;
    tripDetailsTitle: string;
    applyRouteLabel: string;
    chooseRoutePlaceholder: string;
    pickupLabel: string;
    pickupPlaceholder: string;
    dropLabel: string;
    dropPlaceholder: string;
    statusLabel: string;
    fareSectionTitle: string;
    fareTypes: Record<FareType, string>;
    rateLabel: string;
    minKmLabel: string;
    basePriceLabel: string;
    freeKmLabel: string;
    fixedPriceLabel: string;
    estimatedKmLabel: string;
    oneWayKmLabel: string;
    totalKmPreviewLabel: string;
    extrasTitle: string;
    optionalExtrasShow: string;
    optionalExtrasHide: string;
    driverChargeLabel: string;
    tollLabel: string;
    parkingLabel: string;
    nightHaltLabel: string;
    otherChargeNameLabel: string;
    otherChargeNamePlaceholder: string;
    otherChargeAmountLabel: string;
    discountLabel: string;
    gstToggleLabel: string;
    gstTypeLabel: string;
    gstTypes: Record<GstType, string>;
    gstRateLabel: string;
    gstAmountLabel: string;
    subtotalLabel: string;
    noteLabel: string;
    notePlaceholder: string;
    advanceSectionTitle: string;
    advanceAmountLabel: string;
    paymentModeLabel: string;
    advanceDateLabel: string;
    paymentRefLabel: string;
    paymentRefPlaceholder: string;
    paymentNoteLabel: string;
    advanceDefaultNote: string;
    adjustsBillSwitchLabel: string;
    adjustsBillYesHint: string;
    adjustsBillNoHint: string;
    liveTotalTitle: string;
    kmLabel: string;
    baseFareLabel: string;
    extrasLabel: string;
    discountSummaryLabel: string;
    totalLabel: string;
    advanceSummaryLabel: string;
    paidLabel: string;
    balanceLabel: string;
    saveBookingButton: string;
    saveAndBillButton: string;
    pendingFilter: string;
    dateRangeFromLabel: string;
    dateRangeToLabel: string;
    startTripButton: string;
    completeTripButton: string;
    cancelledAdvanceRetained: string;
    cancelledNoRefundNote: string;
    startedAtLabel: string;
    completedAtLabel: string;
    fullyCompletedBadge: string;
    fullyCompletedDesc: string;
    billsShortcut: string;
    paymentModes: Record<PaymentMode, string>;
    doubleBookingError: string;
    startTripModal: {
      title: string;
      subtitle: string;
      autoStartTimeNote: string;
      startKmLabel: string;
      noteLabel: string;
      confirmButton: string;
    };
    cancelModal: {
      title: string;
      reasonLabel: string;
      reasonPlaceholder: string;
      advanceRetainedWarning: string;
      confirmButton: string;
    };
    deleteModal: {
      draftTitle: string;
      draftWarning: string;
      finalizedTitle: string;
      finalizedWarning: string;
      recommendCancelNote: string;
      typeBillNumberLabel: string;
      typeBillNumberPlaceholder: string;
      confirmDeleteButton: string;
      deleteBookingButton: string;
      cancelInsteadButton: string;
    };
    detail: {
      statusSection: string;
      meterSection: string;
      startOdoLabel: string;
      endOdoLabel: string;
      saveMeterButton: string;
      meterSaved: string;
      actualKmNote: string;
      estimatedKmNote: string;
      paymentsSection: string;
      addPaymentButton: string;
      fillFullBalanceButton: string;
      paymentAmountLabel: string;
      paymentDateLabel: string;
      paymentNotePlaceholder: string;
      noPaymentsYet: string;
      deletePaymentConfirm: string;
      cancelBookingButton: string;
      cancelBookingConfirm: string;
      billButton: string;
      backToBooking: string;
      editButton: string;
      notFoundTitle: string;
      notFoundDescription: string;
    };
    confirmation: {
      title: string;
      subtitle: string;
      bookingIdLabel: string;
      copyIdButton: string;
      copiedId: string;
      viewBookingButton: string;
      viewInvoiceButton: string;
      newBookingButton: string;
      savedNotice: string;
      receiptLinkTitle: string;
      copyLinkButton: string;
      preparingReceiptLink: string;
      shareWhatsappReceipt: string;
      openReceiptButton: string;
      receiptCopiedToast: string;
      bookingReceiptTitle: string;
      carBookedLabel: string;
      paymentSummaryTitle: string;
      receiptFooterNote: string;
    };
    paymentSuccess: {
      title: string;
      subtitle: string;
      paidNowLabel: string;
      remainingLabel: string;
      doneButton: string;
    };
    validation: {
      bookingDateRequired: string;
      endAfterStart: string;
      vehicleRequired: string;
      customerRequired: string;
      customerNameRequired: string;
      customerPhoneInvalid: string;
      pickupRequired: string;
      nonNegativeNumber: string;
      endOdoLessThanStart: string;
      paymentAmountInvalid: string;
    };
  };
  calendar: {
    prevMonth: string;
    nextMonth: string;
    todayButton: string;
    weekdaysShort: string[];
    monthNames: string[];
    vehicleLegend: string;
    allVehiclesFilter: string;
    statusLegendTitle: string;
    advanceLabel: string;
    balanceLabel: string;
    fareTypeLabel: string;
    openBooking: string;
    viewBill: string;
    whatsappButton: string;
    startTripButton: string;
    completeTripButton: string;
    bookVehicleButton: string;
    selectedDayTitle: string;
    bookThisDate: string;
    dayBookingsTitle: string;
    noBookingsOnDay: string;
    freeVehiclesTitle: string;
    noFreeVehiclesOnDay: string;
    enquiryLegendNote: string;
    monthTripsLabel: string;
    bookedDaysLabel: string;
    monthPendingLabel: string;
    busyVehiclesLabel: string;
    daysUnit: string;
  };
  home: {
    welcomePrefix: string;
    heroSubtitle: string;
    overviewShortTitle: string;
    businessOverviewTitle: string;
    overviewPeriodThisMonth: string;
    overviewPeriodLast30Days: string;
    overviewPeriodAllTime: string;
    totalEarningsLabel: string;
    revenueShortLabel: string;
    totalBookingsLabel: string;
    activeTripsLabel: string;
    tripsCompletedLabel: string;
    allBookingsShortcut: string;
    todayBookingTitle: string;
    newBookingCta: string;
    totalBilledLabel: string;
    receivedLabel: string;
    pendingBalanceLabel: string;
    ongoingCountLabel: string;
    todayCountLabel: string;
    next7CountLabel: string;
    ongoingNowTitle: string;
    noOngoingTrips: string;
    todayTitle: string;
    noTodayTrips: string;
    next7Title: string;
    noNext7Trips: string;
    latestBookingsTitle: string;
    pendingPaymentsTitle: string;
    noPendingPayments: string;
    addPaymentCta: string;
    expiryTitle: string;
    allDocsOk: string;
    docTypes: Record<DocType, string>;
    expiredAgo: string;
    expiresToday: string;
    expiresIn: string;
    manageVehiclesLink: string;
    addVehicleHintTitle: string;
    addVehicleHintDesc: string;
    goToVehicles: string;
    charts: {
      monthlyIncomeTitle: string;
      receivedVsPendingTitle: string;
      incomePerCarTitle: string;
      noChartData: string;
    };
  };
  settlement: {
    title: string;
    subtitle: string;
    backToBooking: string;
    summaryTitle: string;
    fareSectionTitle: string;
    startOdoOptionalLabel: string;
    endOdoLabel: string;
    totalKmEditableLabel: string;
    fuelIncludedNote: string;
    extrasSectionTitle: string;
    addExtraButton: string;
    removeLine: string;
    otherChargeTitle: string;
    gstSectionTitle: string;
    gstProfileOffNote: string;
    advanceSectionTitle: string;
    noAdvanceText: string;
    advanceDeductedLabel: string;
    advanceNotDeductedLabel: string;
    toggleAdjustHelp: string;
    amountPayableLabel: string;
    paymentsNowTitle: string;
    addPaymentRow: string;
    fillBalanceButton: string;
    receivedNowLabel: string;
    totalReceivedLabel: string;
    balancePendingLabel: string;
    paymentStatuses: Record<PaymentBillStatus, string>;
    saveAndCreateBillButton: string;
    saveCompletedLaterButton: string;
    savingSettlement: string;
  };
  bill: {
    title: string;
    taxInvoiceTitle: string;
    billTitle: string;
    cancellationReceiptTitle: string;
    draftBadge: string;
    finalizedBadge: string;
    replacedBadge: string;
    gstinLabel: string;
    sacLabel: string;
    cgstLabel: string;
    sgstLabel: string;
    igstLabel: string;
    subtotalLabel: string;
    totalInWordsLabel: string;
    bookingDateLabel: string;
    fuelLabel: string;
    farePaidLabel: string;
    nonDeductedAdvanceNote: string;
    fullyPaidBadge: string;
    partlyPaidBadge: string;
    pendingBadge: string;
    bankDetailsHeading: string;
    termsHeading: string;
    downloadPdfButton: string;
    shareButton: string;
    shareCopied: string;
    reprintButton: string;
    createRevisedButton: string;
    paymentReceiptButton: string;
    paymentReceiptTitle: string;
    finalizedReadOnlyBanner: string;
    replacedBanner: string;
    auditSectionTitle: string;
    finalizedAtLabel: string;
    printCountLabel: string;
    revisionReasonLabel: string;
    reviseModal: {
      title: string;
      desc: string;
      reasonLabel: string;
      reasonPlaceholder: string;
      confirmButton: string;
      reasonRequired: string;
    };
    addLaterPaymentButton: string;
    deleteBillButton: string;
    billsList: {
      title: string;
      subtitle: string;
      navLabel: string;
      searchPlaceholder: string;
      allFilter: string;
      totalBilledLabel: string;
      totalReceivedLabel: string;
      totalPendingLabel: string;
      emptyTitle: string;
      emptyDesc: string;
      printsLabel: string;
    };
    printButton: string;
    whatsappButton: string;
    billNoLabel: string;
    billDateLabel: string;
    phonePrefix: string;
    billedToLabel: string;
    vehicleTripLabel: string;
    vehicleLabel: string;
    tripDatesLabel: string;
    routeLabel: string;
    meterReadingLabel: string;
    totalKmLabel: string;
    estimatedLabel: string;
    actualLabel: string;
    chargesHeading: string;
    descriptionCol: string;
    amountCol: string;
    fareLineLabel: string;
    noExtrasLabel: string;
    paymentsHeading: string;
    noPayments: string;
    notesLabel: string;
    scanToPay: string;
    upiPayeeLabel: string;
    upiIdLabel: string;
    amountDueLabel: string;
    paidInFull: string;
    customerSign: string;
    ownerSign: string;
    poweredBy: string;
    assigningBillNo: string;
    noCustomerPhoneHint: string;
    billTypeLabel: string;
    billCategories: Record<
      'advance' | 'partial' | 'fully_completed' | 'overdue' | 'pending' | 'cancelled',
      string
    >;
    publicView: {
      invalidLinkTitle: string;
      invalidLinkDesc: string;
      downloadAction: string;
    };
  };
  accounts: {
    title: string;
    subtitle: string;
    addExpenseButton: string;
    editExpenseTitle: string;
    newExpenseTitle: string;
    monthLabel: string;
    prevMonth: string;
    nextMonth: string;
    receivedIncomeLabel: string;
    bookedFareLabel: string;
    totalExpenseLabel: string;
    netProfitLabel: string;
    perVehicleTitle: string;
    noVehiclesYet: string;
    expensesListTitle: string;
    noExpensesMonth: string;
    allVehiclesFilter: string;
    allTypesFilter: string;
    vehicleLabel: string;
    typeLabel: string;
    amountLabel: string;
    spentOnLabel: string;
    noteLabel: string;
    notePlaceholder: string;
    deleteConfirm: string;
    types: Record<ExpenseType, string>;
    validation: {
      vehicleRequired: string;
      amountInvalid: string;
      dateRequired: string;
    };
  };
  settings: {
    title: string;
    subtitle: string;
    preferencesTitle: string;
    shortcutsTitle: string;
    manageRoutesButton: string;
    manageRoutesDesc: string;
    editProfileButton: string;
    editProfileDesc: string;
    backupTitle: string;
    backupDescription: string;
    downloadCsvButton: string;
    downloadingLabel: string;
    downloadAllButton: string;
    downloadedMessage: string;
    tables: Record<BackupTableName, string>;
    notifications: {
      title: string;
      desc: string;
      enableButton: string;
      enabledBadge: string;
      deniedHint: string;
      unsupportedHint: string;
      testButton: string;
      testTitle: string;
      testBody: string;
      bannerTitle: string;
      bannerDesc: string;
      notNow: string;
      sheetTitle: string;
      allClearText: string;
      manageAlertsLink: string;
      overdueTag: string;
    };
    logoutTitle: string;
  };
  bookingV3: {
    steps: {
      customer: string;
      schedule: string;
      vehicleRoute: string;
      pricing: string;
      advancePayment: string;
      reviewConfirm: string;
    };
    actions: {
      previous: string;
      previousShort: string;
      next: string;
      saveDraft: string;
      saveDraftShort: string;
      confirmBooking: string;
      confirmBookingShort: string;
      editDetails: string;
      recoverDraftTitle: string;
      recoverDraftBody: string;
      restoreDraft: string;
      discardDraft: string;
      recordPayment: string;
      recordPaymentShort: string;
      startJourney: string;
      startJourneyShort: string;
      completeJourney: string;
      completeJourneyShort: string;
      reschedule: string;
      addExpense: string;
      adjustInvoice: string;
      issueRefund: string;
      reverseTransaction: string;
      viewReceipt: string;
      downloadConfirmation: string;
      sendReminderWhatsApp: string;
    };
    statuses: {
      booking: { draft: string; confirmed: string; cancelled: string };
      journey: {
        not_started: string;
        in_progress: string;
        completed: string;
        cancelled: string;
      };
      payment: {
        unpaid: string;
        partially_paid: string;
        fully_paid: string;
        overpaid: string;
        refund_due: string;
        refunded: string;
      };
      invoice: {
        not_generated: string;
        draft: string;
        finalized: string;
        adjusted: string;
        cancelled: string;
      };
      operational: {
        draft: string;
        upcoming: string;
        today_journey: string;
        in_progress: string;
        overdue_completion: string;
        completed: string;
        payment_pending: string;
        overpaid: string;
        cancelled: string;
      };
    };
    fields: {
      bookingId: string;
      bookingDate: string;
      journeyDate: string;
      journeyTime: string;
      returnDate: string;
      returnTime: string;
      returnTimeUnknown: string;
      returnUnknownWarning: string;
      alternateMobile: string;
      customerNotes: string;
      journeyType: { local: string; one_way: string; two_way: string };
      vehicleStartLocation: string;
      viaStops: string;
      addStop: string;
      stopPlaceholder: string;
      distanceModeOneWay: string;
      distanceModeTotal: string;
      enteredDistanceKm: string;
      repositioningKm: string;
      chargeableDistanceKm: string;
      waitingCharges: string;
      extraKm: string;
      extraKmCharges: string;
      discountTypeFixed: string;
      discountTypePercent: string;
      estimatedFare: string;
      finalApprovedFare: string;
      fareChangeReason: string;
      paymentDueDate: string;
      openingOdometer: string;
      closingOdometer: string;
      actualDistance: string;
      journeyStartLocation: string;
      journeyNotes: string;
      recoverableFromCustomer: string;
      approveFixedExtra: string;
    };
    advanceOptions: {
      title: string;
      noneTitle: string;
      noneDesc: string;
      adjustableTitle: string;
      adjustableDesc: string;
      bookingFeeTitle: string;
      bookingFeeDesc: string;
      bothToggleLabel: string;
      bookingFeeAmountLabel: string;
      bookingFeeReceivedLabel: string;
      adjustableAdvanceAmountLabel: string;
      bookingFeeNotice: string;
    };
    paymentCategories: {
      adjustable_advance: string;
      booking_fee: string;
      pre_journey: string;
      during_journey: string;
      completion: string;
      partial_payment: string;
      balance_settlement: string;
      refund: string;
      reversal: string;
    };
    paymentAllocations: {
      fare: string;
      booking_fee: string;
    };
    quickPayButtons: {
      fullBalance: string;
      partialPayment: string;
      bookingFeePayment: string;
    };
    sections: {
      headerStatus: string;
      financialOverview: string;
      customerInfo: string;
      journeySchedule: string;
      vehicleRoute: string;
      fareBreakdown: string;
      paymentHistory: string;
      journeyExpenses: string;
      invoiceReceipts: string;
      activityTimeline: string;
      customerLedger: string;
    };
    sync: {
      offlineNotice: string;
      pendingBanner: string;
      syncNow: string;
      conflictBanner: string;
    };
    reports: {
      earnedRevenue: string;
      bookedValue: string;
      cashReceived: string;
      receivables: string;
      bookingFeeRevenue: string;
      adjustableAdvances: string;
      journeyExpenses: string;
      netProfit: string;
      refunds: string;
      availableFleet: string;
      exportCsv: string;
      generalFleetExpense: string;
      monthView: string;
      weekView: string;
      dayView: string;
      daily: string;
      weekly: string;
      monthly: string;
      yearly: string;
      custom: string;
      moreMetrics: string;
      hideMetrics: string;
    };
    wizard: {
      existingFound: string;
      useExisting: string;
      dateAvailabilityTitle: string;
      dateAvailableTag: string;
      dateBusyTag: string;
      allBusyAlert: string;
      allAvailableOnDate: string;
      upcomingBookedTitle: string;
      noUpcomingBookings: string;
      overlapConflictTag: string;
      availableCount: string;
      addExtraVehicle: string;
      repositioningHint: string;
      modelHintBaseKm: string;
      modelHintPerKm: string;
      modelHintFixed: string;
      extraChargesToggle: string;
      discountToggle: string;
      gstToggle: string;
      gstOffTag: string;
      bifurcatedSummaryTitle: string;
      baseFareComponent: string;
      freeKmIncludedTag: string;
      distanceChargeComponent: string;
      minKmAppliedTag: string;
      fixedFareComponent: string;
      tripFareSubtotal: string;
      extraChargesSubtotal: string;
      taxableSubtotal: string;
      journeyFareTotal: string;
      bookingFeeSeparate: string;
      grandTotalPayable: string;
      editPaymentsNote: string;
      reviewCustomer: string;
      reviewVehicle: string;
      reviewRoute: string;
      reviewModel: string;
      reviewPaymentMode: string;
      confirmNote: string;
    };
    detailLabels: {
      bookingStatus: string;
      journeyStatus: string;
      paymentStatus: string;
      invoiceStatus: string;
      totalReceived: string;
      outstandingBalance: string;
      excessRefundDue: string;
      paidTag: string;
      paymentProgress: string;
      scheduledTrip: string;
      actualStart: string;
      actualReturn: string;
      vehiclesHeading: string;
      journeyTypeLabel: string;
      routeLabel: string;
      chargeableLabel: string;
      originalEstimatedFare: string;
      additionalCharges: string;
      separateNonAdjustableFee: string;
      grandTotalPayable: string;
      journeyExpenses: string;
      journeyProfit: string;
      separateFeeInvoiceLink: string;
      receiptDate: string;
      receiptCategory: string;
      receiptAllocation: string;
      receiptMethod: string;
      receiptAmount: string;
    };
  };
}

export const translations: Record<Language, TranslationBundle> = {
  en: {
    appName: 'SafarBook',
    appTagline: 'Fleet & Trip Operations',
    nav: {
      home: 'Home',
      bookings: 'Bookings',
      calendar: 'Calendar',
      bills: 'Bills',
      more: 'More',
    },
    fab: {
      bookingTrigger: '+ Booking',
      newBooking: 'New Booking',
      addPayment: 'Add Payment',
      addVehicle: 'Add Vehicle',
    },
    controls: {
      primaryNavAria: 'Main navigation',
      themeSystem: 'System',
      themeLight: 'Light',
      themeDark: 'Dark',
      switchToSystem: 'Use system theme',
      switchToDark: 'Switch to dark mode',
      switchToLight: 'Switch to light mode',
      switchToHindi: 'Switch language to Hindi',
      switchToEnglish: 'Switch language to English',
      switchToHinglish: 'Switch language to Hinglish',
      langEnglish: 'English',
      langHindi: 'हिंदी',
      langHinglish: 'Hinglish',
      shortTargetLang: 'हिं',
      fullTargetLang: 'हिंदी',
      languageSectionLabel: 'Language',
      themeSectionLabel: 'Theme',
    },
    common: {
      save: 'Save',
      saving: 'Saving...',
      cancel: 'Cancel',
      edit: 'Edit',
      delete: 'Delete',
      close: 'Close',
      clear: 'Clear',
      active: 'Active',
      inactive: 'Inactive',
      all: 'All',
      notSet: 'Not set',
      seatsUnit: 'seats',
      filter: 'Filter',
      sort: 'Sort',
      moreActions: 'More actions',
      undo: 'Undo',
      unsavedChangesTitle: 'Discard unsaved changes?',
      unsavedChangesDesc: 'Your entered trip details have not been saved yet.',
      discardChanges: 'Discard',
      keepEditing: 'Keep editing',
      updateAvailable: 'Update available',
      refreshNow: 'Refresh',
    },
    pages: {
      home: {
        title: 'Home',
        subtitle: "Today's trips, next 7 days, pending balances and expiry alerts",
        emptyTitle: 'Home dashboard is ready',
        emptyDescription:
          "Once bookings are added, today's trips, upcoming 7-day bookings, pending balances and document expiry warnings will appear here.",
      },
      calendar: {
        title: 'Calendar',
        subtitle: 'Monthly vehicle schedule and free-date lookup',
        emptyTitle: 'Calendar view is ready',
        emptyDescription:
          'Color-coded bookings for each vehicle, multi-day trips and free vehicles by date will appear here in the calendar step.',
      },
      bookings: {
        title: 'Bookings',
        subtitle: 'Enquiries, confirmed trips, meter readings and bills',
        emptyTitle: 'No bookings yet',
        emptyDescription:
          'You will be able to add, edit and manage bookings here with live fare calculations and double-booking protection.',
      },
      more: {
        title: 'More',
        subtitle: 'Vehicles, customers, routes, profile and settings',
        emptyTitle: 'More options are ready',
        emptyDescription: 'Manage vehicles, customers, routes and profile from here.',
      },
      bills: {
        title: 'Bills',
        subtitle: 'Track invoices, payments & reprints',
        emptyTitle: 'No bills yet',
        emptyDescription: 'Create a bill from any booking.',
      },
    },
    states: {
      loading: 'Loading...',
      errorTitle: 'Something went wrong',
      retry: 'Try again',
    },
    auth: {
      loginTitle: 'Sign in to SafarBook',
      loginSubtitle:
        'Owner-only portal for managing bookings, GST invoices, and fleet accounts.',
      heroHeadline: 'Your fleet, in one place.',
      heroSubtext: 'Manage bookings, trips and payments with SafarBook.',
      featureChips: {
        bookingCalendar: 'Schedule & Dispatch',
        billPayment: 'GST Invoices & Dues',
        safePrivate: 'Cloud Secured',
      },
      termsLink: 'Terms',
      privacyLink: 'Privacy',
      termsBody:
        'SafarBook is a private record manager for vehicle owners. You remain solely responsible for booking terms, taxes, and customer invoices.',
      privacyBody:
        'Your bookings, customer contacts, vehicles, bills, and uploaded media belong strictly to your authenticated Google account via Row Level Security.',
      continueWithGoogle: 'Continue with Google',
      redirectingToGoogle: 'Opening Google sign-in...',
      ownerOnlyNote: 'Customers do not need to log in.',
      checkingSession: 'Checking your login...',
      loginFailedTitle: 'Google login did not complete',
      whatToCheckLabel: 'What to check:',
      errorDetailsLabel: 'Details:',
      logout: 'Logout',
      loggingOut: 'Signing out...',
      configTitle: 'Supabase setup needed',
      portWarning:
        'Note: App is open on port {port}, while START-HERE uses http://localhost:5173. If Google login redirects or fails, add this URL to Supabase Redirect URLs & Google Authorized JavaScript origins (or free port 5173).',
      envIssues: {
        missing_env:
          'Create .env.local from .env.example with VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (START-HERE.md Steps 3 & 4), then restart the dev server.',
        placeholder_env:
          'Replace the placeholder values in .env.local with your Supabase Project URL and Publishable key, then restart the dev server.',
        invalid_url:
          'VITE_SUPABASE_URL in .env.local is not a valid URL. Copy Project URL from Supabase > Connect / API Keys.',
        secret_key_used:
          'Do not put a secret or service_role key in .env.local. Use only the Publishable key (sb_publishable_...).',
      },
      hints: {
        redirectUriMismatch:
          'Check Google Cloud Console > Google Auth Platform > Clients > Authorized redirect URIs: add your exact Supabase callback URL (https://<project>.supabase.co/auth/v1/callback).',
        redirectUrlBlocked:
          'Check Supabase > Authentication > URL Configuration: set Site URL to http://localhost:5173 and add http://localhost:5173/** (and current origin) in Redirect URLs. Also check Google Authorized JavaScript origins.',
        providerDisabled:
          'Check Supabase > Authentication > Sign In / Providers > Google: turn Google ON and save your Google Client ID and Client Secret.',
        googleTestUsers:
          'Check Google Cloud Console > Google Auth Platform > Audience: set Audience to External and add your Gmail address under Test users.',
        signupsDisabled:
          'Check Supabase > Authentication > Sign In / Providers: enable "Allow new users to sign up" until your account is created.',
        invalidClient:
          'Check Supabase > Authentication > Sign In / Providers > Google: your Client ID or Client Secret does not match Google Cloud Console.',
        networkOrPaused:
          'Check your internet connection, check VITE_SUPABASE_URL in .env.local, and confirm in Supabase Dashboard that your free project is not paused.',
        profileTableMissing:
          'Check Supabase > SQL Editor: paste and run the entire supabase/schema.sql once so the profiles table exists.',
        general:
          'Check: (1) .env.local has VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, (2) Supabase Google provider + URL Configuration, (3) Google Cloud Console Origins, Callback URI & Test users.',
      },
    },
    profile: {
      title: 'Owner Profile',
      onboardingTitle: 'Complete your profile',
      onboardingSubtitle:
        'Save your details once. These appear on customer bills and WhatsApp summaries.',
      editSubtitle: 'Update business details, branding, bank info, and GST settings.',
      loading: 'Loading your profile...',
      signedInAs: 'Signed in as',
      requiredHint: 'Only business name, owner name and phone are required.',
      businessSectionTitle: 'Business & Owner Details',
      paymentSectionTitle: 'Payment & Bank Details',
      brandingSectionTitle: 'Logo, Signature & Bill Terms',
      gstSectionTitle: 'GST Settings',
      fullNameLabel: 'Owner Name',
      fullNamePlaceholder: 'e.g. Rajesh Tiwari',
      phoneLabel: 'Phone Number',
      phonePlaceholder: '10-digit mobile number',
      altPhoneLabel: 'Alternate Phone (optional)',
      altPhonePlaceholder: 'Second 10-digit mobile number',
      emailLabel: 'Business Email (optional)',
      emailPlaceholder: 'e.g. bookings@bhititravels.in',
      businessNameLabel: 'Business Name',
      businessNamePlaceholder: 'e.g. Bhiti Tour & Travels',
      addressLabel: 'Full Address (optional)',
      addressPlaceholder: 'Office/Shop address, District, State, PIN',
      garageLocationLabel: 'Garage Location (optional)',
      garageLocationPlaceholder: 'e.g. Bhiti, Ambedkar Nagar',
      upiIdLabel: 'UPI ID (optional)',
      upiIdPlaceholder: 'e.g. name@upi',
      upiHint: 'Used to generate the UPI payment QR code on customer bills.',
      bankDetailsLabel: 'Bank Account Details (optional)',
      bankDetailsPlaceholder: 'Bank Name, A/c No, IFSC Code, Branch',
      logoLabel: 'Business Logo (optional)',
      logoHint: 'Appears on top of bills. Compressed under 300 KB automatically.',
      signatureLabel: 'Signature Image (optional)',
      signatureHint: 'Printed at the bottom of bills and invoices.',
      billTermsLabel: 'Bill Terms & Conditions (optional)',
      billTermsPlaceholder: 'e.g. Toll, parking & state tax extra as per actuals.',
      gstSwitchLabel: 'Charge GST on Bills',
      gstSwitchOn: 'GST Enabled',
      gstSwitchOff: 'GST Off',
      gstinLabel: 'GSTIN (optional)',
      gstinPlaceholder: 'e.g. 09ABCDE1234F1Z5',
      gstRateLabel: 'Default GST Rate (%)',
      gstRatePlaceholder: 'Type GST % (e.g. 5)',
      gstRateHint: 'Enter your exact GST % manually (app never guesses a rate).',
      sacCodeLabel: 'SAC Code (optional)',
      sacCodePlaceholder: 'e.g. 996601',
      saveButton: 'Save Profile',
      savingButton: 'Saving...',
      savedMessage: 'Profile saved.',
      backToHome: 'Go to Home',
      validation: {
        fullNameRequired: 'Please enter the owner name.',
        phoneInvalid: 'Enter a valid 10-digit mobile number.',
        altPhoneInvalid: 'Enter a valid 10-digit alternate mobile number.',
        emailInvalid: 'Enter a valid email address.',
        businessNameRequired: 'Please enter your business name.',
        upiInvalid: 'UPI ID should look like name@bank (with no spaces).',
        gstRateRequired: 'Please type a GST rate between 0 and 100.',
      },
    },
    media: {
      uploadPhoto: 'Upload Image',
      changePhoto: 'Change Image',
      removePhoto: 'Remove',
      compressing: 'Compressing...',
      compressedBadge: 'Compressed',
      savedBadge: 'Saved',
      noImage: 'No image',
    },
    more: {
      editProfile: 'Edit Profile',
      manageTitle: 'Manage Business',
      vehiclesDesc: 'Add, edit or deactivate vehicles and document expiry dates',
      customersDesc: 'Search customers, call directly, check history & balances',
      routesDesc: 'Save fixed one-way and round-trip prices',
      accountsDesc: 'Expenses and per-vehicle monthly income & profit',
      settingsDesc: 'Language, theme, routes, CSV backups and logout',
      preferencesTitle: 'Preferences',
      accountTitle: 'Account',
      profileLink: 'Owner Profile',
    },
    vehicles: {
      title: 'Vehicles',
      subtitle: 'Manage your fleet, default rates, colors and document expiry dates',
      addButton: 'Add Vehicle',
      editTitle: 'Edit Vehicle',
      newTitle: 'Add New Vehicle',
      emptyTitle: 'No vehicles added yet',
      emptyDescription:
        'Add your first vehicle (like Ertiga or Dzire) with its registration number, color and default rates.',
      showInactive: 'Show deactivated',
      nameLabel: 'Vehicle Name',
      namePlaceholder: 'e.g. Ertiga',
      regLabel: 'Registration Number',
      regPlaceholder: 'e.g. UP45AB1234',
      sampleImage: 'Sample image',
      photoLabel: 'Vehicle Photo (optional)',
      photoHint: 'Compressed under 300 KB automatically.',
      fuelTypeLabel: 'Fuel Type',
      fuelTypes: {
        petrol: 'Petrol',
        diesel: 'Diesel',
        cng: 'CNG',
        petrol_cng: 'Petrol + CNG',
        electric: 'Electric',
      },
      seatsLabel: 'Seats',
      colorLabel: 'Calendar Color',
      perKmLabel: 'Per KM Rate (₹)',
      basePriceLabel: 'Base Price (₹)',
      insuranceLabel: 'Insurance Expiry',
      pucLabel: 'PUC Expiry',
      permitLabel: 'Permit Expiry',
      documentsTitle: 'Document Expiry Dates (optional)',
      deactivateButton: 'Deactivate',
      reactivateButton: 'Reactivate',
      deactivateConfirm:
        'Deactivate this vehicle? Past bookings and bills remain safe, and you can reactivate it anytime.',
      deactivatedNote: 'Vehicles are deactivated (never deleted) so old bookings stay intact.',
      validation: {
        nameRequired: 'Please enter the vehicle name.',
        regRequired: 'Please enter the registration number.',
        seatsInvalid: 'Seats must be at least 1.',
        rateInvalid: 'Per KM rate cannot be negative.',
        basePriceInvalid: 'Base price cannot be negative.',
        duplicateReg: 'A vehicle with this registration number already exists.',
      },
    },
    customers: {
      title: 'Customers',
      subtitle: 'Search customers, tap to call, view booking history and pending balances',
      addButton: 'Add Customer',
      editTitle: 'Edit Customer',
      newTitle: 'Add Customer',
      emptyTitle: 'No customers yet',
      emptyDescription:
        'Add regular customers or wedding clients here so you can pick them quickly during booking.',
      searchPlaceholder: 'Search by name, phone or address...',
      noSearchTitle: 'No matching customers',
      noSearchDescription: 'Try another name or phone number, or clear the search.',
      nameLabel: 'Customer Name',
      namePlaceholder: 'e.g. Ramesh Verma',
      phoneLabel: 'Phone Number',
      phonePlaceholder: '10-digit mobile number',
      addressLabel: 'Address / Village',
      addressPlaceholder: 'e.g. Bhiti Bazar',
      callButton: 'Call',
      pendingBalance: 'Pending Balance',
      settledLabel: 'Settled',
      refundDueLabel: 'Refund due',
      bookingHistoryTitle: 'Booking History',
      viewHistory: 'History',
      noBookingsYet: 'No bookings recorded for this customer yet.',
      bookingsCount: 'bookings',
      totalLabel: 'Total',
      dueLabel: 'Due',
      statuses: {
        enquiry: 'Enquiry',
        confirmed: 'Booked',
        ongoing: 'Ongoing',
        completed: 'Completed',
        cancelled: 'Cancelled',
      },
      validation: {
        nameRequired: 'Please enter the customer name.',
        phoneInvalid: 'Enter a valid 10-digit phone number (or leave blank).',
      },
    },
    routes: {
      title: 'Routes',
      subtitle: 'Save fixed prices for common trips (one-way and round-trip)',
      addButton: 'Add Route',
      editTitle: 'Edit Route',
      newTitle: 'Add Route',
      emptyTitle: 'No fixed routes yet',
      emptyDescription:
        'Save popular trips like Bhiti to Lucknow so rates prefill when creating a booking.',
      fromLabel: 'From',
      fromPlaceholder: 'e.g. Bhiti',
      toLabel: 'To',
      toPlaceholder: 'e.g. Lucknow',
      oneWayLabel: 'One Way Price (₹)',
      roundTripLabel: 'Round Trip Price (₹)',
      oneWayShort: 'One Way',
      roundTripShort: 'Round Trip',
      deleteConfirm: 'Delete this saved route?',
      validation: {
        fromRequired: 'Please enter the starting place.',
        toRequired: 'Please enter the destination.',
        priceRequired: 'Enter at least one price (one-way or round-trip).',
        priceInvalid: 'Prices cannot be negative.',
      },
    },
    bookings: {
      newButton: 'New Booking',
      newTitle: 'New Booking',
      editTitle: 'Edit Booking',
      backToBookings: 'Bookings',
      emptyTitle: 'No bookings yet',
      emptyDescription:
        'Create your first booking with automatic free-vehicle checks and live fare calculations.',
      noFilterTitle: 'No matching bookings',
      noFilterDescription: 'Try clearing your search or switching the status filter.',
      searchShort: 'Search bookings',
      searchPlaceholder: 'Search customer, vehicle, pickup or drop...',
      allStatuses: 'All',
      startAtLabel: 'Trip Start (IST)',
      endAtLabel: 'Trip End (IST)',
      journeyDateLabel: 'Journey Date',
      returnDateLabel: 'Return Date',
      bookingDateAutoLabel: 'Booking Date',
      tripTypeLabel: 'Trip Type',
      oneWayTrip: 'One Way',
      roundTripLabel: 'Round Trip',
      gstinOptionalLabel: 'Customer GSTIN (optional)',
      gstinPlaceholder: 'e.g. 09ABCDE1234F1Z5',
      customerPhoneSuggestHint: 'Type phone or pick existing customer',
      selectVehicleTitle: 'Select Vehicle',
      freeVehiclesHint: 'Available vehicles for selected dates.',
      noFreeVehicles: 'No active vehicles are free for the chosen dates.',
      busyVehiclesTitle: 'Busy vehicles in this slot',
      busyReasonPrefix: 'Busy',
      noActiveVehiclesLink: 'Add or activate a vehicle first',
      customerSectionTitle: 'Customer',
      existingCustomerTab: 'Existing / Search',
      newCustomerTab: '+ New Customer',
      chooseCustomerPlaceholder: 'Select a customer...',
      tripDetailsTitle: 'Trip & Route Details',
      applyRouteLabel: 'Prefill from Saved Route (optional)',
      chooseRoutePlaceholder: 'Pick a saved route...',
      pickupLabel: 'From',
      pickupPlaceholder: 'e.g. Bhiti',
      dropLabel: 'To',
      dropPlaceholder: 'e.g. Lucknow',
      statusLabel: 'Booking Status',
      fareSectionTitle: 'Fare & Rates',
      fareTypes: {
        per_km: 'Per KM',
        base_km: 'Base + KM',
        fixed: 'Fixed Price',
      },
      rateLabel: 'Rate per KM (₹)',
      minKmLabel: 'Minimum KM',
      basePriceLabel: 'Base Price (₹)',
      freeKmLabel: 'Free KM Included',
      fixedPriceLabel: 'Fixed Price (₹)',
      estimatedKmLabel: 'Total KM',
      oneWayKmLabel: 'One-way KM',
      totalKmPreviewLabel: 'Billable KM',
      extrasTitle: 'Optional Extras, Discount & GST',
      optionalExtrasShow: 'Show Optional Extras, GST & Note',
      optionalExtrasHide: 'Hide Optional Extras',
      driverChargeLabel: 'Driver Allowance (₹)',
      tollLabel: 'Toll (₹)',
      parkingLabel: 'Parking (₹)',
      nightHaltLabel: 'Night Halt (₹)',
      otherChargeNameLabel: 'Other Charge Name',
      otherChargeNamePlaceholder: 'e.g. State Permit / Decoration',
      otherChargeAmountLabel: 'Other Amount (₹)',
      discountLabel: 'Discount (₹)',
      gstToggleLabel: 'Apply GST on this Booking',
      gstTypeLabel: 'GST Split',
      gstTypes: {
        cgst_sgst: 'CGST + SGST (half each)',
        igst: 'IGST (inter-state)',
      },
      gstRateLabel: 'GST Rate (%)',
      gstAmountLabel: 'GST',
      subtotalLabel: 'Subtotal',
      noteLabel: 'Note (optional)',
      notePlaceholder: 'Wedding timing, extra stops, etc.',
      advanceSectionTitle: 'Advance Payment (optional)',
      advanceAmountLabel: 'Advance Amount (₹)',
      paymentModeLabel: 'Payment Mode',
      advanceDateLabel: 'Advance Date',
      paymentRefLabel: 'Reference / UPI ID (optional)',
      paymentRefPlaceholder: 'Txn ID, UPI ref, or cheque no.',
      paymentNoteLabel: 'Payment Note',
      advanceDefaultNote: 'Advance',
      adjustsBillSwitchLabel: 'Deduct advance from total bill',
      adjustsBillYesHint: 'Yes — reduces balance pending',
      adjustsBillNoHint: 'No — kept as separate received advance (pending stays full total)',
      liveTotalTitle: 'Live Summary',
      kmLabel: 'Trip KM',
      baseFareLabel: 'Trip Fare',
      extrasLabel: 'Extras',
      discountSummaryLabel: 'Discount',
      totalLabel: 'Total Bill',
      advanceSummaryLabel: 'Advance',
      paidLabel: 'Received',
      balanceLabel: 'Balance Pending',
      saveBookingButton: 'Save Booking',
      saveAndBillButton: 'Save & Make Bill',
      pendingFilter: 'Pending Money',
      dateRangeFromLabel: 'From Date',
      dateRangeToLabel: 'To Date',
      startTripButton: 'Start Trip',
      completeTripButton: 'Complete Trip',
      cancelledAdvanceRetained: 'Cancelled, advance retained',
      cancelledNoRefundNote: 'No refund on cancellation. Received advance stays as income and balance is ₹0.',
      startedAtLabel: 'Trip Started',
      completedAtLabel: 'Trip Completed',
      fullyCompletedBadge: 'Booking Fully Completed',
      fullyCompletedDesc:
        'Full payment has been received. Balance is ₹0, so payment options are hidden.',
      billsShortcut: 'All Bills',
      paymentModes: {
        cash: 'Cash',
        upi: 'UPI',
        bank: 'Bank Transfer',
        card: 'Card',
        cheque: 'Cheque',
        other: 'Other',
      },
      doubleBookingError:
        'This vehicle already has a confirmed booking for the selected schedule.',
      startTripModal: {
        title: 'Start Trip',
        subtitle: 'Moves booking to Ongoing and saves the start date & time automatically.',
        autoStartTimeNote: 'Start date & time will be saved automatically',
        startKmLabel: 'Start Odometer KM (optional)',
        noteLabel: 'Start Note (optional)',
        confirmButton: 'Confirm Start Trip',
      },
      cancelModal: {
        title: 'Cancel Booking',
        reasonLabel: 'Cancellation Reason (optional)',
        reasonPlaceholder: 'e.g. Customer postponed event',
        advanceRetainedWarning:
          'Received money (₹{amount}) will NOT be refunded — it stays recorded as retained income ("Cancelled, advance retained"), pending balance becomes ₹0, and the car becomes free immediately.',
        confirmButton: 'Confirm Cancel',
      },
      deleteModal: {
        draftTitle: 'Delete Booking / Draft Bill?',
        draftWarning:
          'This will permanently remove the booking, its payment history, and any draft bill. This cannot be undone.',
        finalizedTitle: 'Finalized Bill Warning!',
        finalizedWarning:
          'This booking has a Finalized bill ({billNumber}). Tax and accounting records may require preserving finalized bills. We recommend using Cancel instead.',
        recommendCancelNote: 'To permanently delete anyway, type the exact bill number below:',
        typeBillNumberLabel: 'Type bill number to confirm',
        typeBillNumberPlaceholder: 'e.g. SB/2026-27/0001',
        confirmDeleteButton: 'Permanently Delete',
        deleteBookingButton: 'Delete Booking',
        cancelInsteadButton: 'Keep & Cancel Instead',
      },
      detail: {
        statusSection: 'Booking Status',
        meterSection: 'Meter Reading (Odometer)',
        startOdoLabel: 'Start Reading (km)',
        endOdoLabel: 'End Reading (km)',
        saveMeterButton: 'Save Readings',
        meterSaved: 'Meter readings saved.',
        actualKmNote: 'Using actual meter reading',
        estimatedKmNote: 'Using estimated km (add both readings for actual km)',
        paymentsSection: 'Payments & Advance',
        addPaymentButton: 'Add Payment',
        fillFullBalanceButton: 'Fill full balance',
        paymentAmountLabel: 'Amount (₹)',
        paymentDateLabel: 'Paid On',
        paymentNotePlaceholder: 'e.g. Advance, Balance settled',
        noPaymentsYet: 'No payments recorded yet.',
        deletePaymentConfirm: 'Remove this payment entry?',
        cancelBookingButton: 'Cancel Booking',
        cancelBookingConfirm:
          'Cancel this booking? Cancelled bookings no longer block the vehicle.',
        billButton: 'View Bill',
        backToBooking: 'Back to Booking',
        editButton: 'Edit Booking',
        notFoundTitle: 'Booking not found',
        notFoundDescription: 'This booking may have been deleted or does not exist.',
      },
      confirmation: {
        title: 'Booking Confirmed!',
        subtitle: 'Your vehicle booking has been saved and scheduled.',
        bookingIdLabel: 'Booking ID',
        copyIdButton: 'Copy ID',
        copiedId: 'Copied!',
        viewBookingButton: 'View Booking',
        viewInvoiceButton: 'View Invoice',
        newBookingButton: 'New Booking',
        savedNotice: 'Booking details & payment history are saved securely.',
        receiptLinkTitle: 'Shareable Booking Receipt Link',
        copyLinkButton: 'Copy Link',
        preparingReceiptLink: 'Generating shareable receipt link...',
        shareWhatsappReceipt: 'WhatsApp Receipt',
        openReceiptButton: 'Open Receipt',
        receiptCopiedToast: 'Booking receipt link copied',
        bookingReceiptTitle: 'Booking Receipt',
        carBookedLabel: 'Booked Vehicle',
        paymentSummaryTitle: 'Payment Summary',
        receiptFooterNote:
          'This receipt confirms your vehicle booking and payment status.',
      },
      paymentSuccess: {
        title: 'Payment Recorded!',
        subtitle: 'Balance and invoice summary have been updated.',
        paidNowLabel: 'Payment Received',
        remainingLabel: 'Remaining Balance',
        doneButton: 'Done',
      },
      validation: {
        bookingDateRequired: 'Please select a valid booking date.',
        endAfterStart: 'Trip end time must be after start time.',
        vehicleRequired: 'Please select a free vehicle.',
        customerRequired: 'Please select a customer.',
        customerNameRequired: 'Please enter the new customer name.',
        customerPhoneInvalid: 'Enter a valid 10-digit phone number (or leave blank).',
        pickupRequired: 'Please enter the pickup location.',
        nonNegativeNumber: 'Amounts and kilometers cannot be negative.',
        endOdoLessThanStart: 'End meter reading cannot be less than start reading.',
        paymentAmountInvalid: 'Enter a non-zero payment amount.',
      },
    },
    calendar: {
      prevMonth: 'Previous month',
      nextMonth: 'Next month',
      todayButton: 'Today',
      weekdaysShort: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      monthNames: [
        'January',
        'February',
        'March',
        'April',
        'May',
        'June',
        'July',
        'August',
        'September',
        'October',
        'November',
        'December',
      ],
      vehicleLegend: 'Vehicles',
      allVehiclesFilter: 'All Cars',
      statusLegendTitle: 'Status',
      advanceLabel: 'Advance',
      balanceLabel: 'Balance',
      fareTypeLabel: 'Fare Type',
      openBooking: 'Details',
      viewBill: 'Bill',
      whatsappButton: 'WhatsApp',
      startTripButton: 'Start Trip',
      completeTripButton: 'Complete',
      bookVehicleButton: 'Book',
      selectedDayTitle: 'Selected Date',
      bookThisDate: 'Book on this date',
      dayBookingsTitle: 'Bookings',
      noBookingsOnDay: 'No bookings on this date.',
      freeVehiclesTitle: 'Free Vehicles',
      noFreeVehiclesOnDay: 'No free vehicles on this date.',
      enquiryLegendNote: 'Tap or hover a trip for details',
      monthTripsLabel: 'Month Trips',
      bookedDaysLabel: 'Booked Days',
      monthPendingLabel: 'Month Pending',
      busyVehiclesLabel: 'Busy',
      daysUnit: 'days',
    },
    home: {
      welcomePrefix: 'Welcome',
      heroSubtitle: 'Manage your bookings, vehicles and payments',
      overviewShortTitle: 'Overview',
      businessOverviewTitle: 'Business Overview',
      overviewPeriodThisMonth: 'This Month',
      overviewPeriodLast30Days: 'Last 30 Days',
      overviewPeriodAllTime: 'All Time',
      totalEarningsLabel: 'Total Earnings',
      revenueShortLabel: 'Revenue',
      totalBookingsLabel: 'Total Bookings',
      activeTripsLabel: 'Active Trips',
      tripsCompletedLabel: 'Trips Completed',
      allBookingsShortcut: 'All Bookings',
      todayBookingTitle: "Today's Booking",
      newBookingCta: 'New Booking',
      totalBilledLabel: 'Total Billed',
      receivedLabel: 'Total Received',
      pendingBalanceLabel: 'Pending Balance',
      ongoingCountLabel: 'Ongoing Now',
      todayCountLabel: "Today's Trips",
      next7CountLabel: 'Next 7 Days',
      ongoingNowTitle: 'Ongoing Now',
      noOngoingTrips: 'No trips are currently ongoing.',
      todayTitle: "Today's Trips",
      noTodayTrips: 'No trips scheduled for today.',
      next7Title: 'Upcoming Bookings (Next 7 Days)',
      noNext7Trips: 'No upcoming trips in the next 7 days.',
      latestBookingsTitle: 'Latest Bookings',
      pendingPaymentsTitle: 'Pending Payments',
      noPendingPayments: 'No pending customer balances right now.',
      addPaymentCta: 'Add Payment',
      expiryTitle: 'Document Expiry Warnings (Next 30 Days)',
      allDocsOk: 'All active vehicle documents are valid for 30+ days.',
      docTypes: {
        insurance: 'Insurance',
        puc: 'PUC',
        permit: 'Permit',
      },
      expiredAgo: 'Expired {days}d ago',
      expiresToday: 'Expires today',
      expiresIn: 'Expires in {days}d',
      manageVehiclesLink: 'Update Docs',
      addVehicleHintTitle: 'Add your first vehicle',
      addVehicleHintDesc: 'Add a vehicle like Ertiga in Vehicles to start taking bookings.',
      goToVehicles: 'Go to Vehicles',
      charts: {
        monthlyIncomeTitle: 'Monthly Income (Last 6 Months)',
        receivedVsPendingTitle: 'Received vs Pending',
        incomePerCarTitle: 'Income per Car',
        noChartData: 'No payment data yet to plot this chart.',
      },
    },
    settlement: {
      title: 'Complete Trip & Settlement',
      subtitle: 'Verify distance, extras, advance deduction & payments in one place.',
      backToBooking: 'Back to Booking',
      summaryTitle: 'Booking Summary',
      fareSectionTitle: 'Distance & Fare',
      startOdoOptionalLabel: 'Start KM (optional)',
      endOdoLabel: 'End KM (optional)',
      totalKmEditableLabel: 'Total Billable KM',
      fuelIncludedNote: 'Fuel is always included in fare.',
      extrasSectionTitle: 'Optional Extras & Discount',
      addExtraButton: '+ Add Line',
      removeLine: 'Remove',
      otherChargeTitle: 'Other Charge',
      gstSectionTitle: 'GST Calculation',
      gstProfileOffNote: 'GST is turned OFF in Owner Profile.',
      advanceSectionTitle: 'Advance Adjustment',
      noAdvanceText: 'No advance was taken on this booking.',
      advanceDeductedLabel: 'Deducted from Total Bill',
      advanceNotDeductedLabel: 'Not Deducted from Total Bill',
      toggleAdjustHelp: 'Switch if this advance should reduce amount payable.',
      amountPayableLabel: 'Amount Payable',
      paymentsNowTitle: 'Payments Received Now',
      addPaymentRow: '+ Add Payment Entry',
      fillBalanceButton: 'Fill Balance',
      receivedNowLabel: 'Received Now',
      totalReceivedLabel: 'Total Received',
      balancePendingLabel: 'Balance Pending',
      paymentStatuses: {
        paid: 'Paid',
        partly_paid: 'Partly Paid',
        pending: 'Pending',
        cancelled: 'Cancelled',
      },
      saveAndCreateBillButton: 'Save & Create Bill',
      saveCompletedLaterButton: 'Save as Completed (Bill Later)',
      savingSettlement: 'Saving settlement...',
    },
    bill: {
      title: 'Invoice / Bill',
      taxInvoiceTitle: 'Tax Invoice',
      billTitle: 'Bill',
      cancellationReceiptTitle: 'Cancellation Receipt',
      draftBadge: 'Draft',
      finalizedBadge: 'Finalized',
      replacedBadge: 'Replaced',
      gstinLabel: 'GSTIN',
      sacLabel: 'SAC',
      cgstLabel: 'CGST',
      sgstLabel: 'SGST',
      igstLabel: 'IGST',
      subtotalLabel: 'Subtotal',
      totalInWordsLabel: 'Total in Words',
      bookingDateLabel: 'Booking Date',
      fuelLabel: 'Fuel',
      farePaidLabel: 'Fare payments',
      nonDeductedAdvanceNote: 'Not deducted from bill (retained)',
      fullyPaidBadge: 'Fully Paid',
      partlyPaidBadge: 'Partly Paid',
      pendingBadge: 'Pending',
      bankDetailsHeading: 'Bank Details',
      termsHeading: 'Terms & Conditions',
      printButton: 'Print',
      downloadPdfButton: 'Download PDF',
      shareButton: 'Share',
      shareCopied: 'Bill summary & link copied!',
      reprintButton: 'Reprint Snapshot',
      createRevisedButton: 'Create Revised Bill',
      paymentReceiptButton: 'Payment Receipt',
      paymentReceiptTitle: 'Payment Receipt',
      finalizedReadOnlyBanner:
        'This bill is Finalized (snapshot locked). Future profile or rate edits will never alter it.',
      replacedBanner:
        'This bill was Replaced by a revised bill and is kept for records.',
      auditSectionTitle: 'Bill History & Changes',
      finalizedAtLabel: 'Finalized At',
      printCountLabel: 'Print Count',
      revisionReasonLabel: 'Revision Reason',
      reviseModal: {
        title: 'Create Revised Bill',
        desc: 'This marks the current finalized bill as Replaced and issues a new bill number. Reason is mandatory.',
        reasonLabel: 'Reason for Revision',
        reasonPlaceholder: 'e.g. Added missed toll ₹200 / updated customer GSTIN',
        confirmButton: 'Issue Revised Bill',
        reasonRequired: 'Please enter a reason before creating a revised bill.',
      },
      addLaterPaymentButton: 'Add Payment',
      deleteBillButton: 'Delete Bill',
      billsList: {
        title: 'Bills & Invoices',
        subtitle: 'Search bills by customer, bill number, car or date and track payments',
        navLabel: 'Bills',
        searchPlaceholder: 'Search customer, bill number (SB/...), car or date...',
        allFilter: 'All Bills',
        totalBilledLabel: 'Total Billed',
        totalReceivedLabel: 'Total Received',
        totalPendingLabel: 'Total Pending',
        emptyTitle: 'No bills created yet',
        emptyDesc: 'Complete a trip or open "Make Bill" from any booking to generate numbered bills.',
        printsLabel: 'prints',
      },
      whatsappButton: 'WhatsApp',
      billNoLabel: 'Bill No.',
      billDateLabel: 'Bill Date',
      phonePrefix: 'Ph:',
      billedToLabel: 'Customer',
      vehicleTripLabel: 'Vehicle & Trip',
      vehicleLabel: 'Vehicle',
      tripDatesLabel: 'Trip Dates',
      routeLabel: 'Route',
      meterReadingLabel: 'Meter Reading',
      totalKmLabel: 'Distance',
      estimatedLabel: 'Estimated',
      actualLabel: 'Actual',
      chargesHeading: 'Fare & Charges',
      descriptionCol: 'Description',
      amountCol: 'Amount',
      fareLineLabel: 'Trip Fare',
      noExtrasLabel: 'No extra charges',
      paymentsHeading: 'Payments',
      noPayments: 'No payments recorded',
      notesLabel: 'Notes',
      scanToPay: 'Scan UPI QR to pay balance',
      upiPayeeLabel: 'Payee',
      upiIdLabel: 'UPI ID',
      amountDueLabel: 'Balance Due',
      paidInFull: 'Paid in full',
      customerSign: 'Customer Signature',
      ownerSign: 'Owner / Authorized Signatory',
      poweredBy: 'SafarBook',
      assigningBillNo: 'Generating bill number...',
      noCustomerPhoneHint:
        'Customer phone is not saved; WhatsApp will open contact picker.',
      billTypeLabel: 'Bill Status',
      billCategories: {
        advance: 'Advance Bill',
        partial: 'Partial Payment Bill',
        fully_completed: 'Fully Completed Bill',
        overdue: 'Overdue Bill',
        pending: 'Pending Bill',
        cancelled: 'Cancellation Receipt',
      },
      publicView: {
        invalidLinkTitle: 'Bill link unavailable',
        invalidLinkDesc:
          'This bill link may be invalid, expired, or the database public view function has not been enabled yet.',
        downloadAction: 'Download PDF / Print',
      },
    },
    accounts: {
      title: 'Accounts',
      subtitle: 'Add expenses and track per-vehicle monthly income and profit',
      addExpenseButton: 'Add Expense',
      editExpenseTitle: 'Edit Expense',
      newExpenseTitle: 'Add Expense',
      monthLabel: 'Month',
      prevMonth: 'Previous month',
      nextMonth: 'Next month',
      receivedIncomeLabel: 'Income (Received)',
      bookedFareLabel: 'Booked Fare',
      totalExpenseLabel: 'Expenses',
      netProfitLabel: 'Profit',
      perVehicleTitle: 'Per-Vehicle Monthly Summary',
      noVehiclesYet: 'Add a vehicle first to track monthly income and expenses.',
      expensesListTitle: 'Expenses',
      noExpensesMonth: 'No expenses recorded for this month.',
      allVehiclesFilter: 'All Vehicles',
      allTypesFilter: 'All Types',
      vehicleLabel: 'Vehicle',
      typeLabel: 'Expense Type',
      amountLabel: 'Amount (₹)',
      spentOnLabel: 'Spent On',
      noteLabel: 'Note (optional)',
      notePlaceholder: 'e.g. 20L diesel, oil change, driver bata',
      deleteConfirm: 'Delete this expense entry?',
      types: {
        petrol: 'Petrol',
        diesel: 'Diesel',
        cng: 'CNG',
        ev_charging: 'EV Charging',
        toll_tax: 'Toll Tax',
        driver_allowance: 'Driver Allowance',
        service: 'Service',
        driver: 'Driver',
        insurance: 'Insurance',
        other: 'Other',
      },
      validation: {
        vehicleRequired: 'Please select a vehicle.',
        amountInvalid: 'Expense amount must be greater than 0.',
        dateRequired: 'Please choose a date.',
      },
    },
    settings: {
      title: 'Settings',
      subtitle: 'Language, theme, routes, CSV data backup and logout',
      preferencesTitle: 'Language & Theme',
      shortcutsTitle: 'Master Data & Profile',
      manageRoutesButton: 'Manage Routes',
      manageRoutesDesc: 'Fixed one-way & round-trip prices',
      editProfileButton: 'Owner Profile',
      editProfileDesc: 'Business name, phone, garage & UPI ID',
      backupTitle: 'CSV Backup Download',
      backupDescription:
        'Download a CSV backup for each table to open in Excel or Google Sheets. Download backups weekly to stay safe.',
      downloadCsvButton: 'Download CSV',
      downloadingLabel: 'Downloading...',
      downloadAllButton: 'Download All Tables',
      downloadedMessage: 'Downloaded {table} ({count} rows).',
      tables: {
        booking_vehicles:'Car assignments',bills:'Invoices',bill_sequences:'Invoice numbers',receipt_sequences:'Receipt numbers',invoice_adjustments:'Invoice adjustments',audit_logs:'Audit history',
        profiles: 'Profiles',
        vehicles: 'Vehicles',
        customers: 'Customers',
        routes: 'Routes',
        bookings: 'Bookings',
        payments: 'Payments',
        expenses: 'Expenses',
      },
      notifications: {
        title: 'Trip & Payment Notifications',
        desc: 'Get timely alerts on this device for today’s trips, overdue balances, and expiring car documents.',
        enableButton: 'Allow Notifications',
        enabledBadge: 'Notifications Enabled',
        deniedHint:
          'Permission was blocked in browser settings. Enable Notifications for SafarBook in your browser site settings.',
        unsupportedHint: 'Browser notifications are not supported on this device.',
        testButton: 'Send Test Alert',
        testTitle: 'SafarBook Alerts Active',
        testBody: 'You will receive timely reminders for trips, overdue bills and document expiry.',
        bannerTitle: 'Turn on trip & payment alerts',
        bannerDesc: 'Get reminders when trips start today, bills become overdue, or car documents expire.',
        notNow: 'Not now',
        sheetTitle: 'Notifications',
        allClearText: 'All caught up! No pending payments, trips, or expiry alerts right now.',
        manageAlertsLink: 'Notification Settings',
        overdueTag: 'Overdue',
      },
      logoutTitle: 'Account Session',
    },
    bookingV3: {
      steps: {
        customer: 'Customer',
        schedule: 'Schedule',
        vehicleRoute: 'Vehicle & Route',
        pricing: 'Pricing',
        advancePayment: 'Advance & Fee',
        reviewConfirm: 'Review & Confirm',
      },
      actions: {
        previous: 'Previous',
        previousShort: 'Back',
        next: 'Next',
        saveDraft: 'Save as Draft',
        saveDraftShort: 'Save Draft',
        confirmBooking: 'Confirm Booking',
        confirmBookingShort: 'Confirm Booking',
        editDetails: 'Edit Details',
        recoverDraftTitle: 'Unsaved booking draft found',
        recoverDraftBody: 'Restore your previous booking draft or discard it.',
        restoreDraft: 'Restore Draft',
        discardDraft: 'Discard',
        recordPayment: 'Record Payment',
        recordPaymentShort: 'Add Payment',
        startJourney: 'Start Journey',
        startJourneyShort: 'Start Trip',
        completeJourney: 'Complete Journey',
        completeJourneyShort: 'End Trip',
        reschedule: 'Reschedule',
        addExpense: 'Add Expense',
        adjustInvoice: 'Adjust Invoice',
        issueRefund: 'Issue Refund',
        reverseTransaction: 'Reverse Entry',
        viewReceipt: 'View Receipt',
        downloadConfirmation: 'Confirmation & Advance Receipt',
        sendReminderWhatsApp: 'WhatsApp Reminder',
      },
      statuses: {
        booking: { draft: 'Draft', confirmed: 'Confirmed', cancelled: 'Cancelled' },
        journey: {
          not_started: 'Not Started',
          in_progress: 'In Progress',
          completed: 'Completed',
          cancelled: 'Cancelled',
        },
        payment: {
          unpaid: 'Unpaid',
          partially_paid: 'Partially Paid',
          fully_paid: 'Fully Paid',
          overpaid: 'Overpaid',
          refund_due: 'Refund Due',
          refunded: 'Refunded',
        },
        invoice: {
          not_generated: 'Not Generated',
          draft: 'Draft',
          finalized: 'Finalized',
          adjusted: 'Adjusted',
          cancelled: 'Cancelled',
        },
        operational: {
          draft: 'Draft',
          upcoming: 'Upcoming',
          today_journey: 'Today’s Journey',
          in_progress: 'Journey In Progress',
          overdue_completion: 'Return Overdue — Confirm Completion',
          completed: 'Completed',
          payment_pending: 'Payment Pending',
          overpaid: 'Excess / Refund Due',
          cancelled: 'Cancelled',
        },
      },
      fields: {
        bookingId: 'Booking ID',
        bookingDate: 'Booking Date',
        journeyDate: 'Journey Start Date',
        journeyTime: 'Journey Start Time',
        returnDate: 'Return Date',
        returnTime: 'Return Time',
        returnTimeUnknown: 'Return date not fixed yet',
        returnUnknownWarning:
          'Return date is open. The selected vehicle remains blocked from the start date until updated.',
        alternateMobile: 'Alternate Mobile (optional)',
        customerNotes: 'Customer Notes (optional)',
        journeyType: { local: 'Local', one_way: 'One Way', two_way: 'Two Way' },
        vehicleStartLocation: 'Garage / Starting Location (optional)',
        viaStops: 'Intermediate Stops (Via)',
        addStop: 'Add Stop',
        stopPlaceholder: 'e.g. Ayodhya Bypass',
        distanceModeOneWay: 'One-Way Distance',
        distanceModeTotal: 'Round-Trip Total KM',
        enteredDistanceKm: 'Route Distance (KM)',
        repositioningKm: 'Garage to Pickup KM (optional)',
        chargeableDistanceKm: 'Chargeable Distance',
        waitingCharges: 'Waiting Charges (₹)',
        extraKm: 'Extra KM',
        extraKmCharges: 'Extra KM Charges (₹)',
        discountTypeFixed: 'Fixed (₹)',
        discountTypePercent: 'Percentage (%)',
        estimatedFare: 'Estimated Fare',
        finalApprovedFare: 'Final Approved Fare',
        fareChangeReason: 'Fare Change Reason',
        paymentDueDate: 'Payment Due Date (optional)',
        openingOdometer: 'Opening Odometer (km)',
        closingOdometer: 'Closing Odometer (km)',
        actualDistance: 'Actual Distance (km)',
        journeyStartLocation: 'Actual Starting Location',
        journeyNotes: 'Journey Notes',
        recoverableFromCustomer: 'Recoverable from customer (add to fare extras)',
        approveFixedExtra: 'Owner approval: add extra charge to fixed fare',
      },
      advanceOptions: {
        title: 'Advance & Booking Fee',
        noneTitle: 'No Advance',
        noneDesc: 'Confirm booking now with ₹0 received.',
        adjustableTitle: 'Adjustable Advance',
        adjustableDesc: 'Deducted from journey fare on final bill.',
        bookingFeeTitle: 'Separate Booking Fee',
        bookingFeeDesc: 'Slot booking fee — not deducted from journey fare.',
        bothToggleLabel: 'Advance + Booking Fee',
        bookingFeeAmountLabel: 'Separate Booking Fee Payable (₹)',
        bookingFeeReceivedLabel: 'Booking Fee Collected Now (₹)',
        adjustableAdvanceAmountLabel: 'Adjustable Fare Advance Collected Now (₹)',
        bookingFeeNotice:
          'Added on top of journey fare with a separate payment receipt.',
      },
      paymentCategories: {
        adjustable_advance: 'Adjustable Booking Advance',
        booking_fee: 'Non-Adjustable Booking Fee',
        pre_journey: 'Pre-Journey Fare Payment',
        during_journey: 'During-Journey Payment',
        completion: 'Journey Completion Payment',
        partial_payment: 'Partial Payment',
        balance_settlement: 'Outstanding Settlement',
        refund: 'Refund Issued',
        reversal: 'Payment Reversal',
      },
      paymentAllocations: {
        fare: 'Journey Fare',
        booking_fee: 'Separate Booking Fee',
      },
      quickPayButtons: {
        fullBalance: 'Pay Full Balance',
        partialPayment: 'Partial Payment',
        bookingFeePayment: 'Record Booking Fee',
      },
      sections: {
        headerStatus: 'Booking & Independent Statuses',
        financialOverview: 'Financial Overview',
        customerInfo: 'Customer Information',
        journeySchedule: 'Journey Schedule',
        vehicleRoute: 'Vehicle & Route',
        fareBreakdown: 'Fare Breakdown',
        paymentHistory: 'Payment History & Receipts',
        journeyExpenses: 'Journey Expenses & Profit',
        invoiceReceipts: 'Invoice & Receipts',
        activityTimeline: 'Activity Timeline',
        customerLedger: 'Customer Ledger Statement',
      },
      sync: {
        offlineNotice: 'Offline mode — changes queued safely for sync.',
        pendingBanner: 'items waiting to sync',
        syncNow: 'Sync Now',
        conflictBanner: 'Schedule conflict detected during sync',
      },
      reports: {
        earnedRevenue: 'Earned Revenue (ex-GST)',
        bookedValue: 'Total Booked Value',
        cashReceived: 'Cash Received (Net)',
        receivables: 'Outstanding Receivables',
        bookingFeeRevenue: 'Booking Fee Revenue',
        adjustableAdvances: 'Adjustable Advances',
        journeyExpenses: 'Journey Expenses',
        netProfit: 'Net Profit',
        refunds: 'Refunds',
        availableFleet: 'Available Fleet',
        exportCsv: 'Export CSV',
        generalFleetExpense: 'General Fleet Expense',
        monthView: 'Month',
        weekView: 'Week',
        dayView: 'Day',
        daily: 'Daily',
        weekly: 'Weekly',
        monthly: 'Monthly',
        yearly: 'Yearly',
        custom: 'Custom Range',
        moreMetrics: 'Revenue & Advance Details',
        hideMetrics: 'Hide Details',
      },
      wizard: {
        existingFound: 'Existing customer:',
        useExisting: 'Use Existing',
        dateAvailabilityTitle: 'Vehicle Availability (Date-wise)',
        dateAvailableTag: 'Available',
        dateBusyTag: 'Busy',
        allBusyAlert: 'No vehicles are available for the selected dates. Please pick another date.',
        allAvailableOnDate: 'All active vehicles available',
        upcomingBookedTitle: 'Scheduled Bookings',
        noUpcomingBookings: 'No upcoming bookings blocking fleet dates.',
        overlapConflictTag: 'Overlaps selected dates',
        availableCount: '{count} available',
        addExtraVehicle: 'Add additional vehicle',
        repositioningHint: 'Added once (not doubled for Two Way)',
        modelHintBaseKm: 'Base + Extra KM',
        modelHintPerKm: 'Distance × Rate',
        modelHintFixed: 'Agreed Lump-Sum Fare',
        extraChargesToggle: 'Extra Charges',
        discountToggle: 'Discount',
        gstToggle: 'GST',
        gstOffTag: 'Off',
        bifurcatedSummaryTitle: 'Fare Breakdown',
        baseFareComponent: 'Base Fare',
        freeKmIncludedTag: '{km} km free included',
        distanceChargeComponent: 'Distance Charge',
        minKmAppliedTag: 'Min {km} km applied',
        fixedFareComponent: 'Agreed Fixed Fare',
        tripFareSubtotal: 'Trip Fare',
        extraChargesSubtotal: 'Extra Charges',
        taxableSubtotal: 'Taxable Amount',
        journeyFareTotal: 'Journey Fare Total',
        bookingFeeSeparate: 'Separate Booking Fee',
        grandTotalPayable: 'Grand Total',
        editPaymentsNote:
          'Existing payments are tracked in Booking Details. Update Booking Fee or due date below.',
        reviewCustomer: 'Customer',
        reviewVehicle: 'Vehicle',
        reviewRoute: 'Route & Distance',
        reviewModel: 'Pricing Model',
        reviewPaymentMode: 'Payment Method',
        confirmNote:
          'Confirming reserves the vehicle and generates the Booking Confirmation. Final Tax Invoice is generated after trip completion.',
      },
      detailLabels: {
        bookingStatus: 'Booking',
        journeyStatus: 'Journey',
        paymentStatus: 'Payment',
        invoiceStatus: 'Invoice',
        totalReceived: 'Total Received',
        outstandingBalance: 'Outstanding Balance',
        excessRefundDue: 'Excess / Refund Due',
        paidTag: 'Paid',
        paymentProgress: 'Payment Progress',
        scheduledTrip: 'Scheduled Trip',
        actualStart: 'Actual Start',
        actualReturn: 'Actual Return',
        vehiclesHeading: 'Vehicle(s)',
        journeyTypeLabel: 'Journey Type',
        routeLabel: 'Route',
        chargeableLabel: 'Chargeable',
        originalEstimatedFare: 'Original Estimated Fare',
        additionalCharges: 'Additional Charges',
        separateNonAdjustableFee: 'Separate Non-Adjustable Booking Fee',
        grandTotalPayable: 'Grand Total Payable',
        journeyExpenses: 'Journey Expenses',
        journeyProfit: 'Journey Profit (Ex-GST Earned − Expenses)',
        separateFeeInvoiceLink: 'Separate Booking Fee Receipt / Invoice',
        receiptDate: 'Date',
        receiptCategory: 'Category',
        receiptAllocation: 'Allocation',
        receiptMethod: 'Method',
        receiptAmount: 'Amount',
      },
    },
  },
  hi: {
    appName: 'SafarBook',
    appTagline: 'फ्लीट एवं यात्रा प्रबंधन',
    nav: {
      home: 'होम',
      bookings: 'बुकिंग',
      calendar: 'कैलेंडर',
      bills: 'बिल',
      more: 'और',
    },
    fab: {
      bookingTrigger: '+ बुकिंग',
      newBooking: 'नई बुकिंग',
      addPayment: 'पेमेंट जोड़ें',
      addVehicle: 'गाड़ी जोड़ें',
    },
    controls: {
      primaryNavAria: 'मुख्य नेविगेशन',
      themeSystem: 'सिस्टम',
      themeLight: 'लाइट',
      themeDark: 'डार्क',
      switchToSystem: 'सिस्टम थीम इस्तेमाल करें',
      switchToDark: 'डार्क मोड चालू करें',
      switchToLight: 'लाइट मोड चालू करें',
      switchToHindi: 'भाषा हिंदी में बदलें',
      switchToEnglish: 'भाषा अंग्रेज़ी में बदलें',
      switchToHinglish: 'भाषा हिंग्लिश में बदलें',
      langEnglish: 'English',
      langHindi: 'हिंदी',
      langHinglish: 'Hinglish',
      shortTargetLang: 'HG',
      fullTargetLang: 'Hinglish',
      languageSectionLabel: 'भाषा',
      themeSectionLabel: 'थीम',
    },
    common: {
      save: 'सेव करें',
      saving: 'सेव हो रहा है...',
      cancel: 'रद्द करें',
      edit: 'बदलें',
      delete: 'हटाएं',
      close: 'बंद करें',
      clear: 'साफ़ करें',
      active: 'चालू',
      inactive: 'बंद',
      all: 'सभी',
      notSet: 'सेट नहीं',
      seatsUnit: 'सीट',
      filter: 'फ़िल्टर',
      sort: 'क्रम',
      moreActions: 'अन्य विकल्प',
      undo: 'वापस लें',
      unsavedChangesTitle: 'बदलाव छोड़ें?',
      unsavedChangesDesc: 'आपने जो जानकारी भरी है वह अभी सेव नहीं हुई है।',
      discardChanges: 'छोड़ें',
      keepEditing: 'एडिट जारी रखें',
      updateAvailable: 'नया अपडेट उपलब्ध है',
      refreshNow: 'रीफ़्रेश करें',
    },
    pages: {
      home: {
        title: 'होम',
        subtitle: 'आज की ट्रिप्स, अगले 7 दिन, बकाया पैसा और डॉक्यूमेंट अलर्ट',
        emptyTitle: 'होम डैशबोर्ड तैयार है',
        emptyDescription:
          'बुकिंग जुड़ने के बाद आज की ट्रिप्स, अगले 7 दिन की बुकिंग, बकाया रकम और डॉक्यूमेंट एक्सपायरी चेतावनी यहाँ दिखेंगी।',
      },
      calendar: {
        title: 'कैलेंडर',
        subtitle: 'महीने का शेड्यूल और खाली गाड़ियों की जानकारी',
        emptyTitle: 'कैलेंडर पेज तैयार है',
        emptyDescription:
          'हर गाड़ी के अलग रंग में बुकिंग, कई दिनों की ट्रिप्स और किसी भी तारीख की खाली गाड़ियाँ यहाँ दिखेंगी।',
      },
      bookings: {
        title: 'बुकिंग',
        subtitle: 'पूछताछ, पक्की बुकिंग, मीटर रीडिंग और बिल',
        emptyTitle: 'अभी कोई बुकिंग नहीं है',
        emptyDescription:
          'आगे के स्टेप में आप यहाँ से नई बुकिंग बना सकेंगे, किराया देख सकेंगे और डबल बुकिंग अपने आप रुकेगी।',
      },
      more: {
        title: 'और विकल्प',
        subtitle: 'गाड़ियाँ, ग्राहक, रूट, प्रोफ़ाइल और सेटिंग्स',
        emptyTitle: 'अन्य विकल्प तैयार हैं',
        emptyDescription: 'यहाँ से गाड़ियाँ, ग्राहक, रूट और प्रोफ़ाइल संभालें।',
      },
      bills: {
        title: 'बिल',
        subtitle: 'सभी बिल, भुगतान और रीप्रिंट देखें',
        emptyTitle: 'अभी कोई बिल नहीं है',
        emptyDescription: 'किसी भी बुकिंग से तुरंत बिल बनाएं।',
      },
    },
    states: {
      loading: 'लोड हो रहा है...',
      errorTitle: 'कुछ गड़बड़ हो गई',
      retry: 'फिर से कोशिश करें',
    },
    auth: {
      loginTitle: 'SafarBook में साइन इन करें',
      loginSubtitle:
        'बुकिंग, GST बिलिंग और खाता प्रबंधन के लिए केवल वाहन मालिक साइन इन करें।',
      heroHeadline: 'हर गाड़ी का हिसाब एक जगह',
      heroSubtext: 'बुकिंग, यात्रा और पेमेंट संभालें SafarBook के साथ।',
      featureChips: {
        bookingCalendar: 'शेड्यूल एवं डिस्पैच',
        billPayment: 'GST बिल एवं बकाया',
        safePrivate: 'सुरक्षित क्लाउड सिंक',
      },
      termsLink: 'नियम',
      privacyLink: 'प्राइवेसी',
      termsBody:
        'SafarBook गाड़ी मालिकों के निजी रिकॉर्ड के लिए है। बुकिंग की शर्तें, टैक्स और ग्राहक बिल की ज़िम्मेदारी मालिक की होती है।',
      privacyBody:
        'आपकी बुकिंग, ग्राहक, गाड़ियाँ, बिल और फ़ोटो Row Level Security द्वारा केवल आपके Google खाते के लिए सुरक्षित रहते हैं।',
      continueWithGoogle: 'Google से आगे बढ़ें',
      redirectingToGoogle: 'Google लॉगिन खुल रहा है...',
      ownerOnlyNote: 'ग्राहकों को लॉगिन करने की ज़रूरत नहीं है।',
      checkingSession: 'आपका लॉगिन चेक हो रहा है...',
      loginFailedTitle: 'Google लॉगिन पूरा नहीं हो सका',
      whatToCheckLabel: 'क्या चेक करें:',
      errorDetailsLabel: 'त्रुटि विवरण:',
      logout: 'लॉगआउट',
      loggingOut: 'लॉगआउट हो रहा है...',
      configTitle: 'Supabase सेटअप ज़रूरी है',
      portWarning:
        'नोट: ऐप पोर्ट {port} पर खुला है, जबकि START-HERE में http://localhost:5173 सेट है। अगर Google लॉगिन में दिक्कत आए तो इस URL को Supabase Redirect URLs व Google Origins में जोड़ें, या पोर्ट 5173 खाली करें।',
      envIssues: {
        missing_env:
          '.env.example की कॉपी बनाकर .env.local बनाएं और VITE_SUPABASE_URL व VITE_SUPABASE_PUBLISHABLE_KEY भरें (START-HERE.md स्टेप 3 व 4 देखें), फिर dev server रीस्टार्ट करें।',
        placeholder_env:
          '.env.local में placeholder हटाकर अपना असली Supabase Project URL और Publishable key डालें, फिर dev server रीस्टार्ट करें।',
        invalid_url:
          '.env.local में VITE_SUPABASE_URL सही URL नहीं है। Supabase > Connect / API Keys से Project URL कॉपी करें।',
        secret_key_used:
          '.env.local में कभी भी secret या service_role key न डालें। सिर्फ Publishable key (sb_publishable_...) इस्तेमाल करें।',
      },
      hints: {
        redirectUriMismatch:
          'Google Cloud Console > Google Auth Platform > Clients > Authorized redirect URIs चेक करें: वहाँ Supabase का सही callback URL (https://<project>.supabase.co/auth/v1/callback) होना चाहिए।',
        redirectUrlBlocked:
          'Supabase > Authentication > URL Configuration चेक करें: Site URL में http://localhost:5173 और Redirect URLs में http://localhost:5173/** (और अभी का origin) डालें। Google Authorized JavaScript origins भी देखें।',
        providerDisabled:
          'Supabase > Authentication > Sign In / Providers > Google चेक करें: Google चालू (Enable) करें और Client ID व Client Secret सेव करें।',
        googleTestUsers:
          'Google Cloud Console > Google Auth Platform > Audience में External चुनें और अपना Gmail पता Test users में जोड़ें।',
        signupsDisabled:
          'Supabase > Authentication > Sign In / Providers में "Allow new users to sign up" चालू करें ताकि आपका पहला अकाउंट बन सके।',
        invalidClient:
          'Supabase > Authentication > Sign In / Providers > Google में Client ID या Client Secret Google Cloud Console से मेल नहीं खा रहा है।',
        networkOrPaused:
          'इंटरनेट और .env.local का VITE_SUPABASE_URL चेक करें, और Supabase Dashboard में देखें कि आपका free प्रोजेक्ट paused तो नहीं है (Resume दबाएं)।',
        profileTableMissing:
          'Supabase > SQL Editor में जाकर supabase/schema.sql का पूरा SQL एक बार Run करें ताकि profiles टेबल बन जाए।',
        general:
          'ये 3 चीज़ें चेक करें: (1) .env.local में URL और Publishable key, (2) Supabase Google provider व URL Configuration, (3) Google Cloud Console Origins, Callback URI व Test users।',
      },
    },
    profile: {
      title: 'मालिक की प्रोफ़ाइल',
      onboardingTitle: 'अपनी प्रोफ़ाइल पूरी करें',
      onboardingSubtitle:
        'यह जानकारी एक बार सेव करें। यही ग्राहक के बिल और व्हाट्सएप मैसेज में दिखेगी।',
      editSubtitle: 'बिज़नेस की जानकारी, लोगो, बैंक खाता और GST सेटिंग्स बदलें।',
      loading: 'आपकी प्रोफ़ाइल लोड हो रही है...',
      signedInAs: 'लॉगिन ईमेल',
      requiredHint: 'सिर्फ बिज़नेस का नाम, मालिक का नाम और फोन नंबर ज़रूरी हैं।',
      businessSectionTitle: 'बिज़नेस और मालिक की जानकारी',
      paymentSectionTitle: 'पेमेंट और बैंक विवरण',
      brandingSectionTitle: 'लोगो, हस्ताक्षर और बिल शर्तें',
      gstSectionTitle: 'GST सेटिंग्स',
      fullNameLabel: 'मालिक का नाम',
      fullNamePlaceholder: 'जैसे: राजेश तिवारी',
      phoneLabel: 'फोन नंबर',
      phonePlaceholder: '10 अंकों का मोबाइल नंबर',
      altPhoneLabel: 'दूसरा फोन नंबर (वैकल्पिक)',
      altPhonePlaceholder: 'दूसरा 10 अंकों का नंबर',
      emailLabel: 'बिज़नेस ईमेल (वैकल्पिक)',
      emailPlaceholder: 'जैसे: bookings@bhititravels.in',
      businessNameLabel: 'बिज़नेस / ट्रैवल्स का नाम',
      businessNamePlaceholder: 'जैसे: भीटी टूर एंड ट्रैवल्स',
      addressLabel: 'पूरा पता (वैकल्पिक)',
      addressPlaceholder: 'दुकान/ऑफिस का पता, जिला, राज्य, पिन कोड',
      garageLocationLabel: 'गैराज का स्थान / शहर (वैकल्पिक)',
      garageLocationPlaceholder: 'जैसे: भीटी, अंबेडकर नगर',
      upiIdLabel: 'UPI ID (वैकल्पिक)',
      upiIdPlaceholder: 'जैसे: name@upi',
      upiHint: 'ग्राहक के बिल पर पेमेंट QR कोड बनाने के लिए इस्तेमाल होता है।',
      bankDetailsLabel: 'बैंक खाते का विवरण (वैकल्पिक)',
      bankDetailsPlaceholder: 'बैंक का नाम, खाता नंबर, IFSC कोड, शाखा',
      logoLabel: 'बिज़नेस लोगो (वैकल्पिक)',
      logoHint: 'बिल के ऊपर दिखेगा। अपने आप 300 KB से कम में सेव होगा।',
      signatureLabel: 'हस्ताक्षर की फोटो (वैकल्पिक)',
      signatureHint: 'प्रिंट बिल के नीचे दिखाई देगी।',
      billTermsLabel: 'बिल के नियम और शर्तें (वैकल्पिक)',
      billTermsPlaceholder: 'जैसे: टोल, पार्किंग और स्टेट टैक्स अलग से देय होगा।',
      gstSwitchLabel: 'बिल पर GST जोड़ें',
      gstSwitchOn: 'GST चालू है',
      gstSwitchOff: 'GST बंद है',
      gstinLabel: 'GSTIN (वैकल्पिक)',
      gstinPlaceholder: 'जैसे: 09ABCDE1234F1Z5',
      gstRateLabel: 'GST दर (%)',
      gstRatePlaceholder: 'GST % लिखें (जैसे: 5)',
      gstRateHint: 'अपनी सही GST % दर खुद लिखें (ऐप अपने आप अनुमान नहीं लगाएगा)।',
      sacCodeLabel: 'SAC कोड (वैकल्पिक)',
      sacCodePlaceholder: 'जैसे: 996601',
      saveButton: 'प्रोफ़ाइल सेव करें',
      savingButton: 'सेव हो रहा है...',
      savedMessage: 'प्रोफ़ाइल सेव हो गई।',
      backToHome: 'होम पर जाएं',
      validation: {
        fullNameRequired: 'कृपया मालिक का नाम लिखें।',
        phoneInvalid: 'कृपया सही 10 अंकों का मोबाइल नंबर लिखें।',
        altPhoneInvalid: 'कृपया सही 10 अंकों का दूसरा मोबाइल नंबर लिखें।',
        emailInvalid: 'कृपया सही ईमेल पता लिखें।',
        businessNameRequired: 'कृपया अपने बिज़नेस का नाम लिखें।',
        upiInvalid: 'UPI ID name@bank जैसी होनी चाहिए (बिना स्पेस के)।',
        gstRateRequired: 'GST चालू होने पर 0 से 100 के बीच GST दर लिखें।',
      },
    },
    media: {
      uploadPhoto: 'फोटो चुनें',
      changePhoto: 'फोटो बदलें',
      removePhoto: 'हटाएं',
      compressing: 'फोटो छोटी हो रही है...',
      compressedBadge: 'कंप्रेस्ड',
      savedBadge: 'सेव है',
      noImage: 'कोई फोटो नहीं',
    },
    more: {
      editProfile: 'प्रोफ़ाइल बदलें',
      manageTitle: 'बिज़नेस मैनेज करें',
      vehiclesDesc: 'गाड़ियाँ जोड़ें, बदलें, बंद करें और कागज़ात की तारीख देखें',
      customersDesc: 'ग्राहक खोजें, कॉल करें, पुराना हिसाब और बकाया देखें',
      routesDesc: 'तय एकतरफा और आना-जाना किराया सेव करें',
      accountsDesc: 'खर्च और हर गाड़ी की मासिक कमाई व मुनाफा देखें',
      settingsDesc: 'भाषा, थीम, रूट, CSV बैकअप और लॉगआउट',
      preferencesTitle: 'ऐप सेटिंग्स',
      accountTitle: 'अकाउंट',
      profileLink: 'मालिक की प्रोफ़ाइल',
    },
    vehicles: {
      title: 'गाड़ियाँ',
      subtitle: 'अपनी गाड़ियाँ, तय रेट, कैलेंडर का रंग और कागज़ात की तारीख संभालें',
      addButton: 'गाड़ी जोड़ें',
      editTitle: 'गाड़ी बदलें',
      newTitle: 'नई गाड़ी जोड़ें',
      emptyTitle: 'अभी कोई गाड़ी नहीं जुड़ी है',
      emptyDescription:
        'अपनी पहली गाड़ी (जैसे Ertiga या Dzire) नंबर, रंग और शुरुआती रेट के साथ जोड़ें।',
      showInactive: 'बंद गाड़ियाँ दिखाएं',
      nameLabel: 'गाड़ी का नाम',
      namePlaceholder: 'जैसे: Ertiga',
      regLabel: 'गाड़ी नंबर',
      regPlaceholder: 'जैसे: UP45AB1234',
      sampleImage: 'उदाहरण चित्र',
      photoLabel: 'गाड़ी की फोटो (वैकल्पिक)',
      photoHint: 'अपने आप 300 KB से कम में सेव होगी।',
      fuelTypeLabel: 'ईंधन (Fuel Type)',
      fuelTypes: {
        petrol: 'पेट्रोल',
        diesel: 'डीज़ल',
        cng: 'सीएनजी (CNG)',
        petrol_cng: 'पेट्रोल + सीएनजी',
        electric: 'इलेक्ट्रिक',
      },
      seatsLabel: 'सीटें',
      colorLabel: 'कैलेंडर का रंग',
      perKmLabel: 'प्रति KM रेट (₹)',
      basePriceLabel: 'बेस किराया (₹)',
      insuranceLabel: 'बीमा (Insurance) एक्सपायरी',
      pucLabel: 'प्रदूषण (PUC) एक्सपायरी',
      permitLabel: 'परमिट एक्सपायरी',
      documentsTitle: 'डॉक्यूमेंट एक्सपायरी तारीख (वैकल्पिक)',
      deactivateButton: 'बंद करें',
      reactivateButton: 'फिर चालू करें',
      deactivateConfirm:
        'इस गाड़ी को बंद (Deactivate) करें? पुरानी बुकिंग और बिल सुरक्षित रहेंगे, और आप इसे कभी भी फिर चालू कर सकते हैं।',
      deactivatedNote: 'गाड़ियाँ डिलीट नहीं होतीं, सिर्फ बंद होती हैं ताकि पुराने बिल सुरक्षित रहें।',
      validation: {
        nameRequired: 'कृपया गाड़ी का नाम लिखें।',
        regRequired: 'कृपया गाड़ी नंबर लिखें।',
        seatsInvalid: 'सीटें कम से कम 1 होनी चाहिए।',
        rateInvalid: 'प्रति KM रेट 0 से कम नहीं हो सकता।',
        basePriceInvalid: 'बेस किराया 0 से कम नहीं हो सकता।',
        duplicateReg: 'इस गाड़ी नंबर से पहले ही एक गाड़ी जुड़ी हुई है।',
      },
    },
    customers: {
      title: 'ग्राहक',
      subtitle: 'ग्राहक खोजें, एक टैप में कॉल करें, बुकिंग इतिहास और बकाया देखें',
      addButton: 'ग्राहक जोड़ें',
      editTitle: 'ग्राहक बदलें',
      newTitle: 'नया ग्राहक जोड़ें',
      emptyTitle: 'अभी कोई ग्राहक नहीं है',
      emptyDescription:
        'नियमित ग्राहकों या शादी वाले ग्राहकों को यहाँ जोड़ें ताकि बुकिंग करते समय तुरंत चुन सकें।',
      searchPlaceholder: 'नाम, फोन या पते से खोजें...',
      noSearchTitle: 'कोई ग्राहक नहीं मिला',
      noSearchDescription: 'कोई दूसरा नाम या नंबर लिखें, या खोज साफ़ करें।',
      nameLabel: 'ग्राहक का नाम',
      namePlaceholder: 'जैसे: रमेश वर्मा',
      phoneLabel: 'फोन नंबर',
      phonePlaceholder: '10 अंकों का मोबाइल नंबर',
      addressLabel: 'पता / गाँव',
      addressPlaceholder: 'जैसे: भीटी बाज़ार',
      callButton: 'कॉल करें',
      pendingBalance: 'बकाया पैसा',
      settledLabel: 'हिसाब पूरा',
      refundDueLabel: 'वापसी बाकी',
      bookingHistoryTitle: 'बुकिंग का इतिहास',
      viewHistory: 'इतिहास',
      noBookingsYet: 'इस ग्राहक की अभी कोई बुकिंग नहीं है।',
      bookingsCount: 'बुकिंग',
      totalLabel: 'कुल',
      dueLabel: 'बकाया',
      statuses: {
        enquiry: 'पूछताछ',
        confirmed: 'बुक (पक्की)',
        ongoing: 'चालू (ट्रिप पर)',
        completed: 'पूरी हुई',
        cancelled: 'रद्द',
      },
      validation: {
        nameRequired: 'कृपया ग्राहक का नाम लिखें।',
        phoneInvalid: 'सही 10 अंकों का फोन नंबर लिखें (या खाली छोड़ें)।',
      },
    },
    routes: {
      title: 'रूट',
      subtitle: 'आम यात्राओं के तय किराये सेव करें (एकतरफा और आना-जाना)',
      addButton: 'रूट जोड़ें',
      editTitle: 'रूट बदलें',
      newTitle: 'नया रूट जोड़ें',
      emptyTitle: 'अभी कोई तय रूट नहीं है',
      emptyDescription:
        'भीटी से लखनऊ जैसे रूट सेव करें ताकि बुकिंग बनाते समय किराया अपने आप भर जाए।',
      fromLabel: 'कहाँ से',
      fromPlaceholder: 'जैसे: भीटी',
      toLabel: 'कहाँ तक',
      toPlaceholder: 'जैसे: लखनऊ',
      oneWayLabel: 'एकतरफा किराया (₹)',
      roundTripLabel: 'आना-जाना किराया (₹)',
      oneWayShort: 'एकतरफा',
      roundTripShort: 'आना-जाना',
      deleteConfirm: 'इस सेव किए हुए रूट को हटाएं?',
      validation: {
        fromRequired: 'कृपया शुरुआती जगह लिखें।',
        toRequired: 'कृपया गंतव्य (जाने की जगह) लिखें।',
        priceRequired: 'एकतरफा या आना-जाना में से कम से कम एक किराया लिखें।',
        priceInvalid: 'किराया 0 से कम नहीं हो सकता।',
      },
    },
    bookings: {
      newButton: 'नई बुकिंग',
      newTitle: 'नई बुकिंग जोड़ें',
      editTitle: 'बुकिंग बदलें',
      backToBookings: 'बुकिंग लिस्ट',
      emptyTitle: 'अभी कोई बुकिंग नहीं है',
      emptyDescription:
        'अपनी पहली बुकिंग बनाएं — खाली गाड़ी की जांच और किराये का लाइव हिसाब अपने आप होगा।',
      noFilterTitle: 'कोई बुकिंग नहीं मिली',
      noFilterDescription: 'खोज शब्द साफ़ करें या दूसरा स्टेटस चुनें।',
      searchShort: 'बुकिंग खोजें',
      searchPlaceholder: 'ग्राहक, गाड़ी, पिकअप या ड्रॉप से खोजें...',
      allStatuses: 'सभी',
      startAtLabel: 'ट्रिप शुरू (IST)',
      endAtLabel: 'ट्रिप खत्म (IST)',
      journeyDateLabel: 'यात्रा शुरू तारीख',
      returnDateLabel: 'वापसी तारीख',
      bookingDateAutoLabel: 'बुकिंग तारीख',
      tripTypeLabel: 'यात्रा प्रकार',
      oneWayTrip: 'एकतरफा (One Way)',
      roundTripLabel: 'आना-जाना (Round Trip)',
      gstinOptionalLabel: 'ग्राहक GSTIN (वैकल्पिक)',
      gstinPlaceholder: 'जैसे: 09ABCDE1234F1Z5',
      customerPhoneSuggestHint: 'फोन नंबर लिखें या पुराना ग्राहक चुनें',
      selectVehicleTitle: 'गाड़ी चुनें',
      freeVehiclesHint: 'चुनी हुई तारीखों के लिए उपलब्ध गाड़ियाँ।',
      noFreeVehicles: 'चुनी हुई तारीखों पर कोई भी चालू गाड़ी खाली नहीं है।',
      busyVehiclesTitle: 'इन तारीखों पर व्यस्त गाड़ियाँ',
      busyReasonPrefix: 'व्यस्त',
      noActiveVehiclesLink: 'पहले कोई गाड़ी जोड़ें या चालू करें',
      customerSectionTitle: 'ग्राहक विवरण',
      existingCustomerTab: 'पुराना / खोजें',
      newCustomerTab: '+ नया ग्राहक',
      chooseCustomerPlaceholder: 'ग्राहक चुनें...',
      tripDetailsTitle: 'यात्रा और रूट विवरण',
      applyRouteLabel: 'सेव किए रूट से भरें (वैकल्पिक)',
      chooseRoutePlaceholder: 'सेव रूट चुनें...',
      pickupLabel: 'कहाँ से (From)',
      pickupPlaceholder: 'जैसे: भीटी',
      dropLabel: 'कहाँ तक (To)',
      dropPlaceholder: 'जैसे: लखनऊ',
      statusLabel: 'बुकिंग स्टेटस',
      fareSectionTitle: 'किराया और रेट',
      fareTypes: {
        per_km: 'प्रति KM',
        base_km: 'बेस + KM',
        fixed: 'तय कीमत (Fixed)',
      },
      rateLabel: 'प्रति KM रेट (₹)',
      minKmLabel: 'न्यूनतम KM',
      basePriceLabel: 'बेस किराया (₹)',
      freeKmLabel: 'फ्री KM शामिल',
      fixedPriceLabel: 'तय कीमत (₹)',
      estimatedKmLabel: 'कुल KM',
      oneWayKmLabel: 'एक तरफ के KM',
      totalKmPreviewLabel: 'कुल लागू KM',
      extrasTitle: 'अतिरिक्त खर्च, छूट और GST',
      optionalExtrasShow: 'अतिरिक्त खर्च, GST और नोट जोड़ें (वैकल्पिक)',
      optionalExtrasHide: 'अतिरिक्त विकल्प छुपाएं',
      driverChargeLabel: 'ड्राइवर भत्ता (₹)',
      tollLabel: 'टोल (₹)',
      parkingLabel: 'पार्किंग (₹)',
      nightHaltLabel: 'नाइट हॉल्ट (₹)',
      otherChargeNameLabel: 'अन्य खर्च का नाम',
      otherChargeNamePlaceholder: 'जैसे: स्टेट परमिट / सजावट',
      otherChargeAmountLabel: 'अन्य रकम (₹)',
      discountLabel: 'छूट / डिस्काउंट (₹)',
      gstToggleLabel: 'इस बुकिंग पर GST लागू करें',
      gstTypeLabel: 'GST प्रकार',
      gstTypes: {
        cgst_sgst: 'CGST + SGST (आधा-आधा)',
        igst: 'IGST (राज्य के बाहर)',
      },
      gstRateLabel: 'GST दर (%)',
      gstAmountLabel: 'GST',
      subtotalLabel: 'सब-टोटल',
      noteLabel: 'नोट (वैकल्पिक)',
      notePlaceholder: 'शादी का समय, रास्ता या खास बात...',
      advanceSectionTitle: 'एडवांस पेमेंट (वैकल्पिक)',
      advanceAmountLabel: 'एडवांस रकम (₹)',
      paymentModeLabel: 'पेमेंट तरीका',
      advanceDateLabel: 'एडवांस तारीख',
      paymentRefLabel: 'रेफरेंस / UPI ID (वैकल्पिक)',
      paymentRefPlaceholder: 'Txn ID, UPI ref, या चेक नंबर',
      paymentNoteLabel: 'पेमेंट नोट',
      advanceDefaultNote: 'Advance',
      adjustsBillSwitchLabel: 'बिल के कुल टोटल से एडवांस घटाएं',
      adjustsBillYesHint: 'हाँ — बाकी बकाया रकम कम होगी',
      adjustsBillNoHint: 'नहीं — अलग कमाई मानी जाएगी (बकाया पूरा टोटल रहेगा)',
      liveTotalTitle: 'किराये का लाइव हिसाब',
      kmLabel: 'ट्रिप KM',
      baseFareLabel: 'यात्रा किराया',
      extrasLabel: 'अतिरिक्त खर्च',
      discountSummaryLabel: 'छूट',
      totalLabel: 'कुल बिल',
      advanceSummaryLabel: 'एडवांस',
      paidLabel: 'जमा राशि',
      balanceLabel: 'बकाया रकम',
      saveBookingButton: 'बुकिंग सेव करें',
      saveAndBillButton: 'सेव करें और बिल बनाएं',
      pendingFilter: 'बकाया पैसा',
      dateRangeFromLabel: 'तारीख से',
      dateRangeToLabel: 'तारीख तक',
      startTripButton: 'ट्रिप शुरू करें',
      completeTripButton: 'ट्रिप पूरी करें',
      cancelledAdvanceRetained: 'रद्द, एडवांस जब्त (कमाई में)',
      cancelledNoRefundNote: 'रद्द होने पर रिफंड नहीं है। मिला हुआ एडवांस कमाई में रहेगा और बकाया ₹0 है।',
      startedAtLabel: 'ट्रिप शुरू हुई',
      completedAtLabel: 'ट्रिप पूरी हुई',
      fullyCompletedBadge: 'Booking Fully Completed (पूरा भुगतान हो गया)',
      fullyCompletedDesc:
        'पूरा भुगतान मिल चुका है। बकाया ₹0 है, इसलिए पेमेंट जोड़ने का विकल्प हटा दिया गया है।',
      billsShortcut: 'सभी बिल देखें',
      paymentModes: {
        cash: 'नकद (Cash)',
        upi: 'UPI',
        bank: 'बैंक ट्रांसफर',
        card: 'कार्ड',
        cheque: 'चेक',
        other: 'अन्य',
      },
      doubleBookingError:
        'चुनी गई तारीख व समय पर यह वाहन पहले से बुक है।',
      startTripModal: {
        title: 'ट्रिप शुरू करें (Start Trip)',
        subtitle: 'बुकिंग "चालू" हो जाएगी और शुरू करने का समय अपने आप सेव हो जाएगा।',
        autoStartTimeNote: 'शुरू करने की तारीख और समय अपने आप सेव होगा',
        startKmLabel: 'शुरू की मीटर रीडिंग (वैकल्पिक)',
        noteLabel: 'शुरू नोट (वैकल्पिक)',
        confirmButton: 'ट्रिप शुरू करें',
      },
      cancelModal: {
        title: 'बुकिंग रद्द करें',
        reasonLabel: 'रद्द करने का कारण (वैकल्पिक)',
        reasonPlaceholder: 'जैसे: ग्राहक ने प्रोग्राम टाल दिया',
        advanceRetainedWarning:
          'मिला हुआ पैसा (₹{amount}) वापस नहीं होगा — यह आपकी कमाई में रहेगा ("रद्द, एडवांस जब्त"), बकाया ₹0 हो जाएगा और गाड़ी फिर खाली दिखेगी।',
        confirmButton: 'हाँ, बुकिंग रद्द करें',
      },
      deleteModal: {
        draftTitle: 'बुकिंग / ड्राफ्ट बिल डिलीट करें?',
        draftWarning:
          'इससे बुकिंग, उसके पेमेंट और ड्राफ्ट बिल हमेशा के लिए हट जाएंगे। इसे वापस नहीं लाया जा सकता।',
        finalizedTitle: 'पक्का (Finalized) बिल चेतावनी!',
        finalizedWarning:
          'इस बुकिंग का पक्का बिल ({billNumber}) बन चुका है। GST और हिसाब-किताब के लिए रिकॉर्ड रखना ज़रूरी हो सकता है — बेहतर होगा कि डिलीट के बजाय रद्द (Cancel) करें।',
        recommendCancelNote: 'फिर भी हमेशा के लिए डिलीट करने के लिए नीचे पूरा बिल नंबर टाइप करें:',
        typeBillNumberLabel: 'पुष्टि के लिए बिल नंबर टाइप करें',
        typeBillNumberPlaceholder: 'जैसे: SB/2026-27/0001',
        confirmDeleteButton: 'हमेशा के लिए डिलीट करें',
        deleteBookingButton: 'बुकिंग डिलीट करें',
        cancelInsteadButton: 'नहीं, रद्द (Cancel) करें',
      },
      detail: {
        statusSection: 'बुकिंग स्टेटस बदलें',
        meterSection: 'मीटर रीडिंग (Odometer)',
        startOdoLabel: 'शुरू की रीडिंग (km)',
        endOdoLabel: 'आखिरी रीडिंग (km)',
        saveMeterButton: 'रीडिंग सेव करें',
        meterSaved: 'मीटर रीडिंग सेव हो गई।',
        actualKmNote: 'मीटर रीडिंग के असली KM लागू हैं',
        estimatedKmNote: 'अनुमानित KM लागू हैं (असली KM के लिए दोनों रीडिंग डालें)',
        paymentsSection: 'पेमेंट और एडवांस',
        addPaymentButton: 'पेमेंट जोड़ें',
        fillFullBalanceButton: 'पूरा बकाया भरें',
        paymentAmountLabel: 'रकम (₹)',
        paymentDateLabel: 'तारीख',
        paymentNotePlaceholder: 'जैसे: एडवांस, बाकी हिसाब',
        noPaymentsYet: 'अभी कोई पेमेंट दर्ज नहीं है।',
        deletePaymentConfirm: 'क्या यह पेमेंट एंट्री हटाएं?',
        cancelBookingButton: 'बुकिंग रद्द करें',
        cancelBookingConfirm:
          'इस बुकिंग को रद्द करें? रद्द होने के बाद गाड़ी फिर खाली दिखेगी।',
        billButton: 'बिल देखें',
        backToBooking: 'बुकिंग पर वापस जाएं',
        editButton: 'बुकिंग बदलें',
        notFoundTitle: 'बुकिंग नहीं मिली',
        notFoundDescription: 'यह बुकिंग मौजूद नहीं है या हटा दी गई है।',
      },
      confirmation: {
        title: 'बुकिंग पक्की हो गई!',
        subtitle: 'आपकी गाड़ी की बुकिंग सफलतापूर्वक सेव हो गई है।',
        bookingIdLabel: 'बुकिंग आईडी (ID)',
        copyIdButton: 'कॉपी करें',
        copiedId: 'कॉपी हो गया!',
        viewBookingButton: 'बुकिंग देखें',
        viewInvoiceButton: 'बिल / इनवॉइस देखें',
        newBookingButton: 'नई बुकिंग जोड़ें',
        savedNotice: 'बुकिंग विवरण और पेमेंट रिकॉर्ड सुरक्षित सेव हो गए हैं।',
        receiptLinkTitle: 'शेयर करने योग्य बुकिंग रसीद लिंक',
        copyLinkButton: 'लिंक कॉपी करें',
        preparingReceiptLink: 'रसीद लिंक तैयार हो रहा है...',
        shareWhatsappReceipt: 'WhatsApp रसीद',
        openReceiptButton: 'रसीद खोलें',
        receiptCopiedToast: 'बुकिंग रसीद लिंक कॉपी हो गया',
        bookingReceiptTitle: 'बुकिंग रसीद',
        carBookedLabel: 'बुक की गई गाड़ी',
        paymentSummaryTitle: 'पेमेंट विवरण',
        receiptFooterNote:
          'यह रसीद आपकी गाड़ी की पक्की बुकिंग और पेमेंट की स्थिति दर्शाती है।',
      },
      paymentSuccess: {
        title: 'पेमेंट दर्ज हो गया!',
        subtitle: 'बकाया राशि और बिल सारांश अपडेट हो गया है।',
        paidNowLabel: 'प्राप्त पेमेंट',
        remainingLabel: 'बाकी बकाया',
        doneButton: 'ठीक है',
      },
      validation: {
        bookingDateRequired: 'कृपया सही बुकिंग तारीख चुनें।',
        endAfterStart: 'ट्रिप खत्म होने का समय शुरू होने के बाद का होना चाहिए।',
        vehicleRequired: 'कृपया एक खाली गाड़ी चुनें।',
        customerRequired: 'कृपया ग्राहक चुनें।',
        customerNameRequired: 'कृपया नए ग्राहक का नाम लिखें।',
        customerPhoneInvalid: 'सही 10 अंकों का फोन नंबर लिखें (या खाली छोड़ें)।',
        pickupRequired: 'कृपया पिकअप की जगह लिखें।',
        nonNegativeNumber: 'किराया और किलोमीटर 0 से कम नहीं हो सकते।',
        endOdoLessThanStart: 'आखिरी मीटर रीडिंग शुरू की रीडिंग से कम नहीं हो सकती।',
        paymentAmountInvalid: 'कृपया 0 से अलग सही पेमेंट रकम लिखें।',
      },
    },
    calendar: {
      prevMonth: 'पिछला महीना',
      nextMonth: 'अगला महीना',
      todayButton: 'आज',
      weekdaysShort: ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'],
      monthNames: [
        'जनवरी',
        'फ़रवरी',
        'मार्च',
        'अप्रैल',
        'मई',
        'जून',
        'जुलाई',
        'अगस्त',
        'सितंबर',
        'अक्टूबर',
        'नवंबर',
        'दिसंबर',
      ],
      vehicleLegend: 'गाड़ियाँ',
      allVehiclesFilter: 'सभी गाड़ियाँ',
      statusLegendTitle: 'स्टेटस रंग',
      advanceLabel: 'एडवांस',
      balanceLabel: 'बकाया',
      fareTypeLabel: 'किराया प्रकार',
      openBooking: 'विवरण',
      viewBill: 'बिल',
      whatsappButton: 'व्हाट्सएप',
      startTripButton: 'शुरू करें',
      completeTripButton: 'पूरी करें',
      bookVehicleButton: 'बुक करें',
      selectedDayTitle: 'चुनी हुई तारीख',
      bookThisDate: 'इस तारीख पर बुकिंग करें',
      dayBookingsTitle: 'इस दिन की बुकिंग',
      noBookingsOnDay: 'इस तारीख पर कोई बुकिंग नहीं है।',
      freeVehiclesTitle: 'खाली गाड़ियाँ',
      noFreeVehiclesOnDay: 'इस तारीख पर कोई गाड़ी खाली नहीं है।',
      enquiryLegendNote: 'डिटेल के लिए तारीख या बुकिंग पर टैप/होवर करें',
      monthTripsLabel: 'इस माह ट्रिप',
      bookedDaysLabel: 'बुक दिन',
      monthPendingLabel: 'माह बकाया',
      busyVehiclesLabel: 'व्यस्त',
      daysUnit: 'दिन',
    },
    home: {
      welcomePrefix: 'नमस्ते',
      heroSubtitle: 'अपनी बुकिंग, गाड़ियाँ और पेमेंट एक जगह संभालें',
      overviewShortTitle: 'ओवरव्यू',
      businessOverviewTitle: 'बिज़नेस ओवरव्यू',
      overviewPeriodThisMonth: 'इस महीने',
      overviewPeriodLast30Days: 'पिछले 30 दिन',
      overviewPeriodAllTime: 'अब तक (सभी)',
      totalEarningsLabel: 'कुल कमाई',
      revenueShortLabel: 'कमाई',
      totalBookingsLabel: 'कुल बुकिंग',
      activeTripsLabel: 'सक्रिय ट्रिप्स',
      tripsCompletedLabel: 'पूरी हुई ट्रिप',
      allBookingsShortcut: 'सभी बुकिंग',
      todayBookingTitle: 'आज की बुकिंग',
      newBookingCta: 'नई बुकिंग करें',
      totalBilledLabel: 'कुल बिल (Billed)',
      receivedLabel: 'कुल जमा राशि',
      pendingBalanceLabel: 'कुल बकाया रकम',
      ongoingCountLabel: 'अभी चालू ट्रिप्स',
      todayCountLabel: 'आज की ट्रिप्स',
      next7CountLabel: 'अगले 7 दिन',
      ongoingNowTitle: 'अभी चालू ट्रिप्स (Ongoing Now)',
      noOngoingTrips: 'अभी कोई ट्रिप चालू नहीं है।',
      todayTitle: 'आज की ट्रिप्स',
      noTodayTrips: 'आज कोई ट्रिप तय नहीं है।',
      next7Title: 'आने वाली बुकिंग (अगले 7 दिन)',
      noNext7Trips: 'अगले 7 दिनों में कोई ट्रिप तय नहीं है।',
      latestBookingsTitle: 'ताज़ा बुकिंग',
      pendingPaymentsTitle: 'बकाया पेमेंट (वसूली)',
      noPendingPayments: 'अभी किसी ग्राहक पर बकाया नहीं है।',
      addPaymentCta: 'पेमेंट जोड़ें',
      expiryTitle: 'डॉक्यूमेंट एक्सपायरी चेतावनी (अगले 30 दिन)',
      allDocsOk: 'सभी चालू गाड़ियों के कागज़ात 30+ दिनों के लिए वैध हैं।',
      docTypes: {
        insurance: 'बीमा (Insurance)',
        puc: 'प्रदूषण (PUC)',
        permit: 'परमिट',
      },
      expiredAgo: '{days} दिन पहले एक्सपायर',
      expiresToday: 'आज एक्सपायर',
      expiresIn: '{days} दिन में एक्सपायर',
      manageVehiclesLink: 'कागज़ात अपडेट करें',
      addVehicleHintTitle: 'अपनी पहली गाड़ी जोड़ें',
      addVehicleHintDesc: 'बुकिंग शुरू करने के लिए गाड़ियाँ पेज में अपनी पहली गाड़ी जोड़ें।',
      goToVehicles: 'गाड़ियाँ पेज पर जाएं',
      charts: {
        monthlyIncomeTitle: 'महीनेवार कमाई (पिछले 6 महीने)',
        receivedVsPendingTitle: 'जमा बनाम बकाया',
        incomePerCarTitle: 'गाड़ी के हिसाब से कमाई',
        noChartData: 'चार्ट दिखाने के लिए अभी कोई पेमेंट डेटा नहीं है।',
      },
    },
    settlement: {
      title: 'ट्रिप पूरी करें और हिसाब (Settlement)',
      subtitle: 'सही किलोमीटर, अतिरिक्त खर्च, एडवांस और पेमेंट एक ही स्क्रीन पर पक्का करें।',
      backToBooking: 'बुकिंग पर वापस जाएं',
      summaryTitle: 'बुकिंग जानकारी',
      fareSectionTitle: 'दूरी और किराया',
      startOdoOptionalLabel: 'शुरू KM (वैकल्पिक)',
      endOdoLabel: 'आखिरी KM (वैकल्पिक)',
      totalKmEditableLabel: 'कुल लागू KM',
      fuelIncludedNote: 'डीज़ल/ईंधन हमेशा किराये में शामिल रहता है।',
      extrasSectionTitle: 'अतिरिक्त खर्च और छूट (वैकल्पिक)',
      addExtraButton: '+ खर्च जोड़ें',
      removeLine: 'हटाएं',
      otherChargeTitle: 'अन्य खर्च',
      gstSectionTitle: 'GST हिसाब',
      gstProfileOffNote: 'मालिक की प्रोफ़ाइल में GST बंद है।',
      advanceSectionTitle: 'एडवांस एडजस्टमेंट',
      noAdvanceText: 'इस बुकिंग पर कोई एडवांस नहीं लिया गया था।',
      advanceDeductedLabel: 'कुल बिल से घटाया जाएगा',
      advanceNotDeductedLabel: 'कुल बिल से नहीं घटाया जाएगा',
      toggleAdjustHelp: 'जरूरत हो तो यहाँ से एडवांस घटाने का स्विच बदलें।',
      amountPayableLabel: 'देय राशि (Amount Payable)',
      paymentsNowTitle: 'अभी मिला पेमेंट',
      addPaymentRow: '+ एक और पेमेंट जोड़ें',
      fillBalanceButton: 'बाकी भरें',
      receivedNowLabel: 'अभी प्राप्त',
      totalReceivedLabel: 'कुल प्राप्त राशि',
      balancePendingLabel: 'बाकी बकाया',
      paymentStatuses: {
        paid: 'पूरा भुगतान (Paid)',
        partly_paid: 'आंशिक भुगतान (Partly Paid)',
        pending: 'बकाया (Pending)',
        cancelled: 'रद्द',
      },
      saveAndCreateBillButton: 'सेव करें और बिल बनाएं',
      saveCompletedLaterButton: 'पूरी सेव करें (बिल बाद में)',
      savingSettlement: 'हिसाब सेव हो रहा है...',
    },
    bill: {
      title: 'बिल / रसीद',
      taxInvoiceTitle: 'टैक्स इनवॉइस (Tax Invoice)',
      billTitle: 'बिल (Bill)',
      cancellationReceiptTitle: 'रद्दीकरण रसीद (Cancellation Receipt)',
      draftBadge: 'ड्राफ्ट',
      finalizedBadge: 'पक्का (Finalized)',
      replacedBadge: 'बदला हुआ (Replaced)',
      gstinLabel: 'GSTIN',
      sacLabel: 'SAC',
      cgstLabel: 'CGST',
      sgstLabel: 'SGST',
      igstLabel: 'IGST',
      subtotalLabel: 'सब-टोटल',
      totalInWordsLabel: 'शब्दों में कुल राशि',
      bookingDateLabel: 'बुकिंग तारीख',
      fuelLabel: 'ईंधन',
      farePaidLabel: 'किराए का भुगतान',
      nonDeductedAdvanceNote: 'बिल में नहीं घटाया गया (अलग से जमा)',
      fullyPaidBadge: 'पूरा भुगतान हो गया (Fully Paid)',
      partlyPaidBadge: 'आंशिक भुगतान (Partly Paid)',
      pendingBadge: 'बकाया (Pending)',
      bankDetailsHeading: 'बैंक विवरण',
      termsHeading: 'नियम और शर्तें',
      printButton: 'प्रिंट करें',
      downloadPdfButton: 'PDF डाउनलोड करें',
      shareButton: 'शेयर करें',
      shareCopied: 'बिल सारांश और लिंक कॉपी हो गया!',
      reprintButton: 'दोबारा प्रिंट (Reprint)',
      createRevisedButton: 'सुधरा नया बिल बनाएं (Revise)',
      paymentReceiptButton: 'पेमेंट रसीद',
      paymentReceiptTitle: 'पेमेंट रसीद',
      finalizedReadOnlyBanner:
        'यह बिल Finalized (लॉक) है। प्रोफ़ाइल या रेट बदलने से पुराने बिल नहीं बदलेंगे।',
      replacedBanner:
        'इस बिल की जगह नया सुधरा बिल बन चुका है (Replaced); यह सिर्फ रिकॉर्ड के लिए है।',
      auditSectionTitle: 'बिल इतिहास और बदलाव',
      finalizedAtLabel: 'पक्का हुआ समय',
      printCountLabel: 'प्रिंट संख्या',
      revisionReasonLabel: 'बदलाव का कारण',
      reviseModal: {
        title: 'नया सुधरा बिल बनाएं (Create Revised Bill)',
        desc: 'पुराना पक्का बिल "Replaced" हो जाएगा और नया बिल नंबर जारी होगा। कारण लिखना ज़रूरी है।',
        reasonLabel: 'सुधार का कारण',
        reasonPlaceholder: 'जैसे: ₹200 टोल जोड़ना छूट गया / ग्राहक GSTIN सुधार',
        confirmButton: 'नया सुधरा बिल जारी करें',
        reasonRequired: 'कृपया सुधार का कारण लिखें।',
      },
      addLaterPaymentButton: 'पेमेंट जोड़ें',
      deleteBillButton: 'बिल डिलीट करें',
      billsList: {
        title: 'बिल लिस्ट (Invoices)',
        subtitle: 'ग्राहक, बिल नंबर, गाड़ी या तारीख से खोजें और भुगतान देखें',
        navLabel: 'सभी बिल',
        searchPlaceholder: 'ग्राहक, बिल नंबर (SB/...), गाड़ी या तारीख से खोजें...',
        allFilter: 'सभी बिल',
        totalBilledLabel: 'कुल बिल राशि',
        totalReceivedLabel: 'कुल प्राप्त राशि',
        totalPendingLabel: 'कुल बकाया',
        emptyTitle: 'अभी कोई बिल नहीं बना है',
        emptyDesc: 'ट्रिप पूरी करने या बुकिंग से "बिल बनाएं" दबाने पर बिल नंबर के साथ यहाँ दिखेंगे।',
        printsLabel: 'प्रिंट',
      },
      whatsappButton: 'व्हाट्सएप',
      billNoLabel: 'बिल नंबर',
      billDateLabel: 'बिल तारीख',
      phonePrefix: 'फोन:',
      billedToLabel: 'ग्राहक विवरण',
      vehicleTripLabel: 'गाड़ी और यात्रा',
      vehicleLabel: 'गाड़ी',
      tripDatesLabel: 'यात्रा समय',
      routeLabel: 'रास्ता',
      meterReadingLabel: 'मीटर रीडिंग',
      totalKmLabel: 'कुल दूरी',
      estimatedLabel: 'अनुमानित',
      actualLabel: 'असली',
      chargesHeading: 'किराया और शुल्क',
      descriptionCol: 'विवरण',
      amountCol: 'राशि',
      fareLineLabel: 'यात्रा किराया',
      noExtrasLabel: 'कोई अतिरिक्त शुल्क नहीं',
      paymentsHeading: 'प्राप्त भुगतान',
      noPayments: 'अभी कोई भुगतान दर्ज नहीं',
      notesLabel: 'नोट',
      scanToPay: 'बकाया भुगतान के लिए UPI QR स्कैन करें',
      upiPayeeLabel: 'प्राप्तकर्ता',
      upiIdLabel: 'UPI ID',
      amountDueLabel: 'बकाया राशि',
      paidInFull: 'पूरा भुगतान हो चुका है',
      customerSign: 'ग्राहक के हस्ताक्षर',
      ownerSign: 'मालिक के हस्ताक्षर',
      poweredBy: 'SafarBook',
      assigningBillNo: 'बिल नंबर बन रहा है...',
      noCustomerPhoneHint:
        'ग्राहक का फोन नंबर सेव नहीं है; व्हाट्सएप पर नंबर खुद चुनना होगा।',
      billTypeLabel: 'बिल स्थिति',
      billCategories: {
        advance: 'एडवांस बिल (Advance Bill)',
        partial: 'आंशिक भुगतान बिल (Partial Payment Bill)',
        fully_completed: 'पूर्ण भुगतान बिल (Fully Completed Bill)',
        overdue: 'ओवरड्यू बिल (Overdue Bill)',
        pending: 'बकाया बिल (Pending Bill)',
        cancelled: 'रद्द रसीद (Cancelled)',
      },
      publicView: {
        invalidLinkTitle: 'बिल लिंक उपलब्ध नहीं है',
        invalidLinkDesc:
          'यह बिल लिंक गलत हो सकता है या Supabase में पब्लिक बिल व्यू अभी चालू नहीं है।',
        downloadAction: 'PDF डाउनलोड / प्रिंट करें',
      },
    },
    accounts: {
      title: 'हिसाब-किताब',
      subtitle: 'खर्च जोड़ें और हर गाड़ी की महीने की कमाई, खर्च और मुनाफा देखें',
      addExpenseButton: 'खर्च जोड़ें',
      editExpenseTitle: 'खर्च बदलें',
      newExpenseTitle: 'नया खर्च जोड़ें',
      monthLabel: 'महीना',
      prevMonth: 'पिछला महीना',
      nextMonth: 'अगला महीना',
      receivedIncomeLabel: 'कमाई (जमा राशि)',
      bookedFareLabel: 'कुल बुक किराया',
      totalExpenseLabel: 'कुल खर्च',
      netProfitLabel: 'मुनाफा (Profit)',
      perVehicleTitle: 'हर गाड़ी का मासिक हिसाब',
      noVehiclesYet: 'हिसाब देखने के लिए पहले कोई गाड़ी जोड़ें।',
      expensesListTitle: 'इस महीने के खर्च',
      noExpensesMonth: 'इस महीने कोई खर्च दर्ज नहीं है।',
      allVehiclesFilter: 'सभी गाड़ियाँ',
      allTypesFilter: 'सभी प्रकार',
      vehicleLabel: 'गाड़ी',
      typeLabel: 'खर्च का प्रकार',
      amountLabel: 'रकम (₹)',
      spentOnLabel: 'खर्च की तारीख',
      noteLabel: 'नोट (वैकल्पिक)',
      notePlaceholder: 'जैसे: 20L डीज़ल, सर्विसिंग, ड्राइवर खर्चा',
      deleteConfirm: 'क्या यह खर्च हटाएं?',
      types: {
        petrol: 'पेट्रोल',
        diesel: 'डीज़ल',
        cng: 'सीएनजी (CNG)',
        ev_charging: 'ईवी चार्जिंग (EV)',
        toll_tax: 'टोल टैक्स',
        driver_allowance: 'ड्राइवर भत्ता',
        service: 'सर्विस / मरम्मत',
        driver: 'ड्राइवर',
        insurance: 'बीमा (Insurance)',
        other: 'अन्य',
      },
      validation: {
        vehicleRequired: 'कृपया गाड़ी चुनें।',
        amountInvalid: 'खर्च की रकम 0 से अधिक होनी चाहिए।',
        dateRequired: 'कृपया खर्च की तारीख चुनें।',
      },
    },
    settings: {
      title: 'सेटिंग्स',
      subtitle: 'भाषा, थीम, रूट, CSV डेटा बैकअप और लॉगआउट',
      preferencesTitle: 'भाषा और थीम',
      shortcutsTitle: 'रूट और प्रोफ़ाइल',
      manageRoutesButton: 'रूट संभालें',
      manageRoutesDesc: 'तय एकतरफा और आना-जाना किराया',
      editProfileButton: 'मालिक की प्रोफ़ाइल',
      editProfileDesc: 'बिज़नेस नाम, फोन, गैराज और UPI ID',
      backupTitle: 'CSV बैकअप डाउनलोड',
      backupDescription:
        'हर टेबल का CSV बैकअप डाउनलोड करें (Excel या Google Sheets में खुलेगा)। हर हफ्ते बैकअप लेना सुरक्षित रहता है।',
      downloadCsvButton: 'CSV डाउनलोड',
      downloadingLabel: 'डाउनलोड हो रहा है...',
      downloadAllButton: 'सभी टेबल डाउनलोड करें',
      downloadedMessage: '{table} डाउनलोड हो गया ({count} पंक्तियाँ)।',
      tables: {
        booking_vehicles:'बुकिंग की गाड़ियाँ',bills:'बिल',bill_sequences:'बिल क्रमांक',receipt_sequences:'रसीद क्रमांक',invoice_adjustments:'बिल समायोजन',audit_logs:'गतिविधियाँ',
        profiles: 'प्रोफ़ाइल (Profiles)',
        vehicles: 'गाड़ियाँ (Vehicles)',
        customers: 'ग्राहक (Customers)',
        routes: 'रूट (Routes)',
        bookings: 'बुकिंग (Bookings)',
        payments: 'पेमेंट (Payments)',
        expenses: 'खर्च (Expenses)',
      },
      notifications: {
        title: 'ट्रिप और पेमेंट नोटिफिकेशन',
        desc: 'आज की ट्रिप, ओवरड्यू बकाया और गाड़ी के दस्तावेज़ की समय-समय पर अलर्ट पाएं।',
        enableButton: 'नोटिफिकेशन चालू करें',
        enabledBadge: 'नोटिफिकेशन चालू है',
        deniedHint:
          'ब्राउज़र में अनुमति ब्लॉक है। कृपया ब्राउज़र साइट सेटिंग से SafarBook के लिए नोटिफिकेशन चालू करें।',
        unsupportedHint: 'इस ब्राउज़र/डिवाइस में नोटिफिकेशन उपलब्ध नहीं है।',
        testButton: 'टेस्ट अलर्ट भेजें',
        testTitle: 'SafarBook अलर्ट चालू हो गया',
        testBody: 'अब आपको ट्रिप, ओवरड्यू बिल और डॉक्यूमेंट एक्सपायरी के रिमाइंडर मिलेंगे।',
        bannerTitle: 'ट्रिप और पेमेंट अलर्ट चालू करें',
        bannerDesc: 'आज की ट्रिप, ओवरड्यू बकाया और बीमा/PUC की समय पर सूचना पाएं।',
        notNow: 'अभी नहीं',
        sheetTitle: 'नोटिफिकेशन',
        allClearText: 'सब कुछ ठीक है! अभी कोई बकाया, ट्रिप या डॉक्यूमेंट अलर्ट नहीं है।',
        manageAlertsLink: 'नोटिफिकेशन सेटिंग्स',
        overdueTag: 'ओवरड्यू',
      },
      logoutTitle: 'अकाउंट से बाहर निकलें',
    },
    bookingV3: {
      steps: {
        customer: 'कस्टमर',
        schedule: 'शेड्यूल',
        vehicleRoute: 'गाड़ी व रूट',
        pricing: 'किराया',
        advancePayment: 'एडवांस व शुल्क',
        reviewConfirm: 'रिव्यू व कन्फर्म',
      },
      actions: {
        previous: 'पिछला',
        previousShort: 'पिछला',
        next: 'आगे बढ़ें',
        saveDraft: 'ड्राफ्ट सेव करें',
        saveDraftShort: 'ड्राफ्ट',
        confirmBooking: 'बुकिंग पक्की करें',
        confirmBookingShort: 'बुकिंग पक्की',
        editDetails: 'बदलाव करें',
        recoverDraftTitle: 'अधूरी बुकिंग ड्राफ्ट मिली',
        recoverDraftBody: 'पिछला ड्राफ्ट वापस लोड करें या हटा दें।',
        restoreDraft: 'ड्राफ्ट लोड करें',
        discardDraft: 'हटाएं',
        recordPayment: 'पेमेंट दर्ज करें',
        recordPaymentShort: 'पेमेंट जोड़ें',
        startJourney: 'यात्रा शुरू करें',
        startJourneyShort: 'शुरू करें',
        completeJourney: 'यात्रा पूरी करें',
        completeJourneyShort: 'पूरी करें',
        reschedule: 'तारीख बदलें',
        addExpense: 'खर्च जोड़ें',
        adjustInvoice: 'इनवॉइस एडजस्ट करें',
        issueRefund: 'रिफंड दें',
        reverseTransaction: 'एंट्री रिवर्स करें',
        viewReceipt: 'रसीद देखें',
        downloadConfirmation: 'बुकिंग कन्फर्मेशन व एडवांस रसीद',
        sendReminderWhatsApp: 'WhatsApp रिमाइंडर',
      },
      statuses: {
        booking: { draft: 'ड्राफ्ट', confirmed: 'कन्फर्म', cancelled: 'रद्द' },
        journey: {
          not_started: 'शुरू नहीं हुई',
          in_progress: 'यात्रा चालू है',
          completed: 'पूरी हुई',
          cancelled: 'रद्द',
        },
        payment: {
          unpaid: 'बकाया (Unpaid)',
          partially_paid: 'आंशिक भुगतान',
          fully_paid: 'पूरा भुगतान',
          overpaid: 'अतिरिक्त भुगतान',
          refund_due: 'रिफंड बाकी',
          refunded: 'रिफंड हो गया',
        },
        invoice: {
          not_generated: 'अभी नहीं बना',
          draft: 'ड्राफ्ट',
          finalized: 'फाइनल इनवॉइस',
          adjusted: 'संशोधित (Adjusted)',
          cancelled: 'रद्द',
        },
        operational: {
          draft: 'ड्राफ्ट',
          upcoming: 'आगामी यात्रा',
          today_journey: 'आज की यात्रा',
          in_progress: 'यात्रा चालू है',
          overdue_completion: 'रिटर्न समय पूरा — पूर्ण कन्फर्म करें',
          completed: 'पूरी हुई',
          payment_pending: 'पेमेंट बाकी है',
          overpaid: 'अतिरिक्त / रिफंड बाकी',
          cancelled: 'रद्द',
        },
      },
      fields: {
        bookingId: 'बुकिंग आईडी',
        bookingDate: 'बुकिंग की तारीख',
        journeyDate: 'यात्रा शुरू तारीख',
        journeyTime: 'शुरू समय',
        returnDate: 'वापसी की तारीख',
        returnTime: 'वापसी समय',
        returnTimeUnknown: 'वापसी तारीख अभी तय नहीं है',
        returnUnknownWarning:
          'वापसी तारीख तय नहीं है। अपडेट होने तक यह गाड़ी शुरुआती तारीख से ब्लॉक रहेगी।',
        alternateMobile: 'वैकल्पिक मोबाइल नंबर',
        customerNotes: 'कस्टमर नोट (वैकल्पिक)',
        journeyType: { local: 'लोकल', one_way: 'एकतरफा (One Way)', two_way: 'आना-जाना (Two Way)' },
        vehicleStartLocation: 'गैराज / शुरुआती स्थान (वैकल्पिक)',
        viaStops: 'रास्ते के स्टॉप (Via)',
        addStop: 'स्टॉप जोड़ें',
        stopPlaceholder: 'जैसे: अयोध्या बाईपास',
        distanceModeOneWay: 'एकतरफा दूरी',
        distanceModeTotal: 'आने-जाने की कुल दूरी',
        enteredDistanceKm: 'रूट दूरी (KM)',
        repositioningKm: 'गैराज से पिकअप दूरी (वैकल्पिक)',
        chargeableDistanceKm: 'बिल योग्य दूरी',
        waitingCharges: 'वेटिंग चार्ज (₹)',
        extraKm: 'अतिरिक्त KM',
        extraKmCharges: 'अतिरिक्त KM चार्ज (₹)',
        discountTypeFixed: 'तय छूट (₹)',
        discountTypePercent: 'प्रतिशत छूट (%)',
        estimatedFare: 'अनुमानित किराया',
        finalApprovedFare: 'अंतिम स्वीकृत किराया',
        fareChangeReason: 'किराया बदलाव का कारण',
        paymentDueDate: 'बकाया भुगतान तारीख (वैकल्पिक)',
        openingOdometer: 'शुरुआती मीटर (KM)',
        closingOdometer: 'वापसी मीटर (KM)',
        actualDistance: 'वास्तविक दूरी (KM)',
        journeyStartLocation: 'यात्रा शुरू स्थान',
        journeyNotes: 'यात्रा नोट्स',
        recoverableFromCustomer: 'कस्टमर से वसूल योग्य (बिल में जोड़ें)',
        approveFixedExtra: 'मालिक की सहमति: फिक्स किराए में अतिरिक्त चार्ज जोड़ें',
      },
      advanceOptions: {
        title: 'एडवांस व बुकिंग शुल्क',
        noneTitle: 'बिना एडवांस',
        noneDesc: '₹0 एडवांस पर बुकिंग कन्फर्म करें।',
        adjustableTitle: 'किराए में कटने वाला एडवांस',
        adjustableDesc: 'अंतिम बिल के यात्रा किराए से घट जाएगा।',
        bookingFeeTitle: 'अलग बुकिंग शुल्क',
        bookingFeeDesc: 'केवल गाड़ी बुकिंग शुल्क — किराए से नहीं घटेगा।',
        bothToggleLabel: 'एडवांस + अलग बुकिंग शुल्क',
        bookingFeeAmountLabel: 'अलग बुकिंग शुल्क देय (₹)',
        bookingFeeReceivedLabel: 'अभी मिला बुकिंग शुल्क (₹)',
        adjustableAdvanceAmountLabel: 'अभी मिला एडजस्टेबल एडवांस (₹)',
        bookingFeeNotice:
          'यह यात्रा किराए के अतिरिक्त शुल्क है और इसकी अलग रसीद बनेगी।',
      },
      paymentCategories: {
        adjustable_advance: 'एडजस्टेबल बुकिंग एडवांस',
        booking_fee: 'नॉन-एडजस्टेबल बुकिंग शुल्क',
        pre_journey: 'यात्रा से पहले का पेमेंट',
        during_journey: 'यात्रा के दौरान पेमेंट',
        completion: 'यात्रा समाप्ति पेमेंट',
        partial_payment: 'आंशिक पेमेंट',
        balance_settlement: 'बकाया निपटान',
        refund: 'रिफंड दिया गया',
        reversal: 'पेमेंट रिवर्सल',
      },
      paymentAllocations: {
        fare: 'यात्रा किराया',
        booking_fee: 'अलग बुकिंग शुल्क',
      },
      quickPayButtons: {
        fullBalance: 'पूरा बकाया भरें',
        partialPayment: 'आंशिक पेमेंट',
        bookingFeePayment: 'बुकिंग शुल्क दर्ज करें',
      },
      sections: {
        headerStatus: 'बुकिंग और स्वतंत्र स्टेटस',
        financialOverview: 'वित्तीय सारांश',
        customerInfo: 'कस्टमर विवरण',
        journeySchedule: 'यात्रा समय सारणी',
        vehicleRoute: 'गाड़ी और रूट',
        fareBreakdown: 'किराए का पूरा हिसाब',
        paymentHistory: 'पेमेंट इतिहास व रसीदें',
        journeyExpenses: 'यात्रा खर्च व मुनाफ़ा',
        invoiceReceipts: 'इनवॉइस व रसीदें',
        activityTimeline: 'गतिविधि इतिहास',
        customerLedger: 'कस्टमर खाता बही',
      },
      sync: {
        offlineNotice: 'ऑफ़लाइन मोड — बदलाव सिंक कतार में सुरक्षित हैं।',
        pendingBanner: 'एंट्री सिंक होने बाकी हैं',
        syncNow: 'अभी सिंक करें',
        conflictBanner: 'सिंक के दौरान गाड़ी स्लॉट टकराव मिला',
      },
      reports: {
        earnedRevenue: 'अर्जित आय (बिना GST)',
        bookedValue: 'कुल बुक किराया मूल्य',
        cashReceived: 'वास्तविक प्राप्त नकद/ऑनलाइन',
        receivables: 'बकाया प्राप्य राशि',
        bookingFeeRevenue: 'बुकिंग शुल्क आय',
        adjustableAdvances: 'एडजस्टेबल एडवांस',
        journeyExpenses: 'यात्रा खर्च',
        netProfit: 'शुद्ध लाभ',
        refunds: 'रिफंड',
        availableFleet: 'उपलब्ध वाहन',
        exportCsv: 'CSV डाउनलोड',
        generalFleetExpense: 'सामान्य वाहन खर्च',
        monthView: 'माह',
        weekView: 'सप्ताह',
        dayView: 'दिन',
        daily: 'दैनिक',
        weekly: 'साप्ताहिक',
        monthly: 'मासिक',
        yearly: 'वार्षिक',
        custom: 'कस्टम रेंज',
        moreMetrics: 'आय व एडवांस विवरण',
        hideMetrics: 'विवरण छुपाएं',
      },
      wizard: {
        existingFound: 'मौजूदा ग्राहक:',
        useExisting: 'यही चुनें',
        dateAvailabilityTitle: 'गाड़ी की उपलब्धता (तारीख अनुसार)',
        dateAvailableTag: 'उपलब्ध',
        dateBusyTag: 'व्यस्त',
        allBusyAlert: 'चुनी तारीखों पर कोई गाड़ी खाली नहीं है। कृपया ऊपर तारीख बदलें।',
        allAvailableOnDate: 'सभी चालू गाड़ियाँ खाली हैं',
        upcomingBookedTitle: 'पहले से बुक तारीखें',
        noUpcomingBookings: 'आगामी कोई बुकिंग नहीं है — सभी गाड़ियाँ खाली हैं।',
        overlapConflictTag: 'चुनी तारीख से टकराव',
        availableCount: '{count} उपलब्ध',
        addExtraVehicle: 'अतिरिक्त गाड़ी जोड़ें',
        repositioningHint: 'एक बार जुड़ेगी (Two Way में दोगुनी नहीं होगी)',
        modelHintBaseKm: 'बेस + अतिरिक्त KM',
        modelHintPerKm: 'दूरी × रेट',
        modelHintFixed: 'तय एकमुश्त किराया',
        extraChargesToggle: 'अतिरिक्त चार्ज',
        discountToggle: 'छूट (Discount)',
        gstToggle: 'GST',
        gstOffTag: 'बंद',
        bifurcatedSummaryTitle: 'किराए का पूरा विवरण',
        baseFareComponent: 'बेस किराया',
        freeKmIncludedTag: '{km} km शामिल',
        distanceChargeComponent: 'दूरी शुल्क',
        minKmAppliedTag: 'न्यूनतम {km} km लागू',
        fixedFareComponent: 'तय किराया',
        tripFareSubtotal: 'मूल किराया',
        extraChargesSubtotal: 'अतिरिक्त चार्ज',
        taxableSubtotal: 'कर योग्य राशि',
        journeyFareTotal: 'यात्रा किराया कुल',
        bookingFeeSeparate: 'अलग बुकिंग शुल्क',
        grandTotalPayable: 'कुल देय राशि',
        editPaymentsNote:
          'मौजूदा पेमेंट बुकिंग विवरण पेज पर हैं। यहाँ आप बुकिंग शुल्क या अंतिम तारीख बदल सकते हैं।',
        reviewCustomer: 'ग्राहक',
        reviewVehicle: 'गाड़ी',
        reviewRoute: 'रूट व दूरी',
        reviewModel: 'किराया प्रकार',
        reviewPaymentMode: 'पेमेंट तरीका',
        confirmNote:
          'कन्फर्म करने पर गाड़ी बुक हो जाएगी और बुकिंग रसीद बन जाएगी। फाइनल बिल यात्रा पूरी होने पर बनेगा।',
      },
      detailLabels: {
        bookingStatus: 'बुकिंग',
        journeyStatus: 'यात्रा',
        paymentStatus: 'पेमेंट',
        invoiceStatus: 'इनवॉइस',
        totalReceived: 'कुल प्राप्त',
        outstandingBalance: 'बकाया राशि',
        excessRefundDue: 'अतिरिक्त / रिफंड बाकी',
        paidTag: 'मिला',
        paymentProgress: 'पेमेंट प्रगति',
        scheduledTrip: 'निर्धारित यात्रा',
        actualStart: 'वास्तविक शुरुआत',
        actualReturn: 'वास्तविक वापसी',
        vehiclesHeading: 'गाड़ी',
        journeyTypeLabel: 'यात्रा प्रकार',
        routeLabel: 'रूट',
        chargeableLabel: 'बिल योग्य दूरी',
        originalEstimatedFare: 'शुरुआती अनुमानित किराया',
        additionalCharges: 'अतिरिक्त चार्ज',
        separateNonAdjustableFee: 'अलग नॉन-एडजस्टेबल बुकिंग शुल्क',
        grandTotalPayable: 'कुल देय राशि',
        journeyExpenses: 'यात्रा खर्च',
        journeyProfit: 'यात्रा मुनाफ़ा (बिना GST आय − खर्च)',
        separateFeeInvoiceLink: 'अलग बुकिंग शुल्क रसीद / बिल',
        receiptDate: 'तारीख',
        receiptCategory: 'श्रेणी',
        receiptAllocation: 'मद',
        receiptMethod: 'तरीका',
        receiptAmount: 'राशि',
      },
    },
  },
  hinglish: {
    appName: 'SafarBook',
    appTagline: 'Gaadi Booking & Hisaab Manager',
    nav: {
      home: 'Home',
      bookings: 'Bookings',
      calendar: 'Calendar',
      bills: 'Bills',
      more: 'Aur',
    },
    fab: {
      bookingTrigger: '+ Booking',
      newBooking: 'Nayi Booking',
      addPayment: 'Payment Jodein',
      addVehicle: 'Gaadi Jodein',
    },
    controls: {
      primaryNavAria: 'Main navigation',
      themeSystem: 'System',
      themeLight: 'Light',
      themeDark: 'Dark',
      switchToSystem: 'System theme lagayein',
      switchToDark: 'Dark mode chalu karein',
      switchToLight: 'Light mode chalu karein',
      switchToHindi: 'Bhasha Hindi mein badlein',
      switchToEnglish: 'Bhasha English mein badlein',
      switchToHinglish: 'Bhasha Hinglish mein badlein',
      langEnglish: 'English',
      langHindi: 'हिंदी',
      langHinglish: 'Hinglish',
      shortTargetLang: 'EN',
      fullTargetLang: 'English',
      languageSectionLabel: 'Bhasha (Language)',
      themeSectionLabel: 'Theme',
    },
    common: {
      save: 'Save Karein',
      saving: 'Save ho raha hai...',
      cancel: 'Cancel Karein',
      edit: 'Badlein',
      delete: 'Delete Karein',
      close: 'Band Karein',
      clear: 'Saaf Karein',
      active: 'Chalu',
      inactive: 'Band',
      all: 'Sabhi',
      notSet: 'Set nahi hai',
      seatsUnit: 'seat',
      filter: 'Filter',
      sort: 'Kram',
      moreActions: 'Aur Options',
      undo: 'Wapas Lein',
      unsavedChangesTitle: 'Bina save kiye bahar jayein?',
      unsavedChangesDesc: 'Jo detail aapne bhari hai woh abhi save nahi hui hai.',
      discardChanges: 'Chhodein',
      keepEditing: 'Edit Jaari Rakhein',
      updateAvailable: 'Naya update aaya hai',
      refreshNow: 'Refresh Karein',
    },
    pages: {
      home: {
        title: 'Home',
        subtitle: 'Business overview, quick actions aur notifications',
        emptyTitle: 'Home dashboard taiyar hai',
        emptyDescription:
          'Jaise hi booking judengi, aapki kamai, bookings aur baki hisaab yahan dikhega.',
      },
      calendar: {
        title: 'Calendar',
        subtitle: 'Har din ka schedule aur kaun si gaadi khali hai',
        emptyTitle: 'Calendar taiyar hai',
        emptyDescription:
          'Alag-alag rangon mein har gaadi ki booking aur khali tarikh yahan dikhegi.',
      },
      bookings: {
        title: 'Bookings',
        subtitle: 'Pichli, aaj ki, aane wali bookings aur payment hisaab',
        emptyTitle: 'Abhi koi booking nahi hai',
        emptyDescription:
          'Nayi Booking dabakar customer aur gaadi book karein, double booking apne aap rukegi.',
      },
      more: {
        title: 'Aur',
        subtitle: 'Gaadiyan, customers, routes, profile aur settings',
        emptyTitle: 'Sab options taiyar hain',
        emptyDescription: 'Yahan se apni gaadiyan, customers, routes aur profile chalayein.',
      },
      bills: {
        title: 'Bills',
        subtitle: 'Saare bills, payments aur PDF reprints ek jagah',
        emptyTitle: 'Abhi koi bill nahi bana hai',
        emptyDescription: 'Kisi bhi booking se bill ya receipt banayein.',
      },
    },
    states: {
      loading: 'Load ho raha hai...',
      errorTitle: 'Kuch gadbad ho gayi',
      retry: 'Dobara Koshish Karein',
    },
    auth: {
      loginTitle: 'SafarBook mein Login Karein',
      loginSubtitle:
        'Sirf gaadi maalik ke liye — booking, GST bill aur khata ek saath sambhalein.',
      heroHeadline: 'Har safar ka hisaab',
      heroSubtext: 'Apni bookings, trips aur payments ek jagah sambhalein.',
      featureChips: {
        bookingCalendar: 'Schedule & Dispatch',
        billPayment: 'GST Bills & Bakaya',
        safePrivate: 'Cloud Surakshit',
      },
      termsLink: 'Niyam',
      privacyLink: 'Privacy',
      termsBody:
        'SafarBook sirf gaadi maalik ke hisaab ke liye hai. Booking ki shartein, tax aur bill ke zimmedar aap khud rahenge.',
      privacyBody:
        'Aapki saari bookings, customers, gaadiyan, bills aur photos sirf aapke Google login par Row Level Security ke saath safe rehti hain.',
      continueWithGoogle: 'Google se Login Karein',
      redirectingToGoogle: 'Google login khul raha hai...',
      ownerOnlyNote: 'Customers ko login karne ki zaroorat nahi hai.',
      checkingSession: 'Aapka login check ho raha hai...',
      loginFailedTitle: 'Google login poora nahi ho paya',
      whatToCheckLabel: 'Kya check karein:',
      errorDetailsLabel: 'Jaankari:',
      logout: 'Logout Karein',
      loggingOut: 'Logout ho raha hai...',
      configTitle: 'Supabase setup zaroori hai',
      portWarning:
        'Dhyan dein: App port {port} par khula hai, jabki START-HERE mein http://localhost:5173 set hai. Agar Google login fail ho to is URL ko Supabase Redirect URLs aur Google Origins mein jodein.',
      envIssues: {
        missing_env:
          '.env.local file mein VITE_SUPABASE_URL aur VITE_SUPABASE_PUBLISHABLE_KEY daalein, phir dev server restart karein.',
        placeholder_env:
          '.env.local ke placeholder hata kar asli Supabase Project URL aur Publishable key daalein.',
        invalid_url:
          '.env.local mein VITE_SUPABASE_URL sahi nahi hai. Supabase Dashboard se sahi Project URL copy karein.',
        secret_key_used:
          '.env.local mein secret ya service_role key bilkul na daalein. Sirf Publishable key daalein.',
      },
      hints: {
        redirectUriMismatch:
          'Google Cloud Console > Authorized redirect URIs mein apna Supabase callback URL (https://<project>.supabase.co/auth/v1/callback) check karein.',
        redirectUrlBlocked:
          'Supabase > Authentication > URL Configuration mein Site URL aur Redirect URLs check karein.',
        providerDisabled:
          'Supabase > Authentication > Providers mein Google ko ON karke Client ID aur Secret save karein.',
        googleTestUsers:
          'Google Cloud Console > Audience mein apna Gmail address Test users mein jodein.',
        signupsDisabled:
          'Supabase Authentication mein "Allow new users to sign up" ON karein.',
        invalidClient:
          'Supabase Google provider mein Client ID ya Secret galat hai — Google Cloud Console se match karein.',
        networkOrPaused:
          'Apna internet check karein aur dekhein ki Supabase project paused to nahi hai.',
        profileTableMissing:
          'Supabase SQL Editor mein supabase/schema.sql ko ek baar poora run karein.',
        general:
          'Check karein: (1) .env.local keys, (2) Supabase Google provider aur URLs, (3) Google Cloud Console Redirect URI aur Test users.',
      },
    },
    profile: {
      title: 'Owner Profile',
      onboardingTitle: 'Apni Profile Poori Karein',
      onboardingSubtitle:
        'Apne business aur bank ki detail ek baar bharein — yahi sab bill aur WhatsApp par jayegi.',
      editSubtitle: 'Business details, logo, bank info aur GST settings badlein.',
      loading: 'Profile load ho rahi hai...',
      signedInAs: 'Login id:',
      requiredHint: 'Sirf Business ka naam, Owner ka naam aur Phone number zaroori hai.',
      businessSectionTitle: 'Business & Owner Details',
      paymentSectionTitle: 'Payment & Bank Details',
      brandingSectionTitle: 'Logo, Signature aur Bill Shartein',
      gstSectionTitle: 'GST Settings',
      fullNameLabel: 'Owner ka Naam',
      fullNamePlaceholder: 'jaise: Ankit Nishad',
      phoneLabel: 'Phone Number',
      phonePlaceholder: '10 anko ka mobile number',
      altPhoneLabel: 'Doosra Phone Number (optional)',
      altPhonePlaceholder: 'Doosra 10 anko ka number',
      emailLabel: 'Business Email (optional)',
      emailPlaceholder: 'jaise: booking@bhititravels.in',
      businessNameLabel: 'Business ka Naam',
      businessNamePlaceholder: 'jaise: Bhiti Tour & Travels',
      addressLabel: 'Office / Shop Pata (optional)',
      addressPlaceholder: 'Pata, Zila, Rajya, PIN',
      garageLocationLabel: 'Garage ki Jagah (optional)',
      garageLocationPlaceholder: 'jaise: Bhiti, Ambedkar Nagar',
      upiIdLabel: 'UPI ID (optional)',
      upiIdPlaceholder: 'jaise: naam@upi',
      upiHint: 'Isse customer bill par UPI QR code apne aap banega.',
      bankDetailsLabel: 'Bank Account Details (optional)',
      bankDetailsPlaceholder: 'Bank ka Naam, A/c No, IFSC, Branch',
      logoLabel: 'Business Logo (optional)',
      logoHint: 'Bill ke upar dikhega (300 KB se kam mein save hota hai).',
      signatureLabel: 'Signature Photo (optional)',
      signatureHint: 'Bill ke niche print hoga.',
      billTermsLabel: 'Bill ki Shartein / Terms (optional)',
      billTermsPlaceholder: 'jaise: Toll, parking aur state tax alag se dena hoga.',
      gstSwitchLabel: 'Bill par GST Lagayein',
      gstSwitchOn: 'GST Chalu Hai',
      gstSwitchOff: 'GST Band Hai',
      gstinLabel: 'GSTIN Number (optional)',
      gstinPlaceholder: 'jaise: 09ABCDE1234F1Z5',
      gstRateLabel: 'Default GST Rate (%)',
      gstRatePlaceholder: 'GST % likhein (jaise 5)',
      gstRateHint: 'Apna sahi GST % khud bharein.',
      sacCodeLabel: 'SAC Code (optional)',
      sacCodePlaceholder: 'jaise: 996601',
      saveButton: 'Profile Save Karein',
      savingButton: 'Save ho raha hai...',
      savedMessage: 'Profile save ho gayi.',
      backToHome: 'Home par Jayein',
      validation: {
        fullNameRequired: 'Kripya owner ka naam bharein.',
        phoneInvalid: 'Sahi 10 anko ka mobile number bharein.',
        altPhoneInvalid: 'Sahi 10 anko ka doosra number bharein.',
        emailInvalid: 'Sahi email address likhein.',
        businessNameRequired: 'Kripya business ka naam bharein.',
        upiInvalid: 'UPI ID naam@bank jaisi honi chahiye (bina space ke).',
        gstRateRequired: '0 se 100 ke beech sahi GST % likhein.',
      },
    },
    media: {
      uploadPhoto: 'Photo Upload Karein',
      changePhoto: 'Photo Badlein',
      removePhoto: 'Hatayein',
      compressing: 'Chhota ho raha hai...',
      compressedBadge: 'Compressed',
      savedBadge: 'Saved',
      noImage: 'Photo nahi',
    },
    more: {
      editProfile: 'Profile Badlein',
      manageTitle: 'Business Sambhalein',
      vehiclesDesc: 'Gaadi jodein, badlein aur kagazat ki tarikh dekhein',
      customersDesc: 'Customer khojein, call karein aur baki khata dekhein',
      routesDesc: 'Common routes ke fixed one-way aur round-trip rate save karein',
      accountsDesc: 'Gaadi ka kharcha aur mahine ki kamai-munafa dekhein',
      settingsDesc: 'Bhasha, theme, routes, CSV backup aur logout',
      preferencesTitle: 'App Pasand (Preferences)',
      accountTitle: 'Account',
      profileLink: 'Owner Profile',
    },
    vehicles: {
      title: 'Gaadiyan',
      subtitle: 'Apni gaadiyan, rate, rang aur kagazat ki tarikh manage karein',
      addButton: 'Gaadi Jodein',
      editTitle: 'Gaadi Badlein',
      newTitle: 'Nayi Gaadi Jodein',
      emptyTitle: 'Abhi koi gaadi nahi judi hai',
      emptyDescription:
        'Apni pehli gaadi (jaise Ertiga ya Dzire) uske number aur rate ke saath jodein.',
      showInactive: 'Band gaadiyan dikhayein',
      nameLabel: 'Gaadi ka Naam',
      namePlaceholder: 'jaise: Ertiga',
      regLabel: 'Gaadi Number',
      regPlaceholder: 'jaise: UP45AB1234',
      sampleImage: 'Sample photo',
      photoLabel: 'Gaadi ki Photo (optional)',
      photoHint: '300 KB se kam mein apne aap save hogi.',
      fuelTypeLabel: 'Fuel Type',
      fuelTypes: {
        petrol: 'Petrol',
        diesel: 'Diesel',
        cng: 'CNG',
        petrol_cng: 'Petrol + CNG',
        electric: 'Electric',
      },
      seatsLabel: 'Seats',
      colorLabel: 'Calendar Color',
      perKmLabel: 'Per KM Rate (₹)',
      basePriceLabel: 'Base Charge (₹)',
      insuranceLabel: 'Insurance Expiry',
      pucLabel: 'PUC Expiry',
      permitLabel: 'Permit Expiry',
      documentsTitle: 'Documents Expiry Tarikh (optional)',
      deactivateButton: 'Band Karein',
      reactivateButton: 'Chalu Karein',
      deactivateConfirm:
        'Is gaadi ko band karein? Purani bookings aur bills safe rahenge aur aap kabhi bhi chalu kar sakte hain.',
      deactivatedNote: 'Gaadiyan delete nahi hotin, sirf band hotin hain taki purana hisaab safe rahe.',
      validation: {
        nameRequired: 'Kripya gaadi ka naam likhein.',
        regRequired: 'Kripya gaadi number likhein.',
        seatsInvalid: 'Seats kam se kam 1 honi chahiye.',
        rateInvalid: 'Per KM rate 0 se kam nahi ho sakta.',
        basePriceInvalid: 'Base charge 0 se kam nahi ho sakta.',
        duplicateReg: 'Is gaadi number se pehle se ek gaadi joodi hai.',
      },
    },
    customers: {
      title: 'Customers',
      subtitle: 'Customer khojein, ek click mein call karein aur khata dekhein',
      addButton: 'Customer Jodein',
      editTitle: 'Customer Badlein',
      newTitle: 'Naya Customer Jodein',
      emptyTitle: 'Abhi koi customer nahi hai',
      emptyDescription:
        'Regular ya shaadi wale customers ko yahan jodein taki booking mein turant mil jayein.',
      searchPlaceholder: 'Naam, phone ya pate se khojein...',
      noSearchTitle: 'Koi customer nahi mila',
      noSearchDescription: 'Doosra naam ya number likhein, ya search saaf karein.',
      nameLabel: 'Customer ka Naam',
      namePlaceholder: 'jaise: Ramesh Verma',
      phoneLabel: 'Phone Number',
      phonePlaceholder: '10 anko ka mobile number',
      addressLabel: 'Pata / Gaon',
      addressPlaceholder: 'jaise: Bhiti Bazar',
      callButton: 'Call Karein',
      pendingBalance: 'Baki Paisa',
      settledLabel: 'Hisaab Poora',
      refundDueLabel: 'Wapas Dena Hai',
      bookingHistoryTitle: 'Booking History',
      viewHistory: 'Khata / History',
      noBookingsYet: 'Is customer ki abhi koi booking nahi hai.',
      bookingsCount: 'bookings',
      totalLabel: 'Total',
      dueLabel: 'Baki',
      statuses: {
        enquiry: 'Enquiry',
        confirmed: 'Booked',
        ongoing: 'Chalu Trip',
        completed: 'Poori Hui',
        cancelled: 'Cancel',
      },
      validation: {
        nameRequired: 'Kripya customer ka naam likhein.',
        phoneInvalid: 'Sahi 10 anko ka number likhein (ya khali chhodein).',
      },
    },
    routes: {
      title: 'Routes',
      subtitle: 'Aam trips ke fixed one-way aur round-trip kiraye save karein',
      addButton: 'Route Jodein',
      editTitle: 'Route Badlein',
      newTitle: 'Naya Route Jodein',
      emptyTitle: 'Abhi koi fixed route save nahi hai',
      emptyDescription:
        'Jaise Bhiti se Lucknow ke fixed rate save karein taki booking karte waqt turant bhar jayein.',
      fromLabel: 'Kahan Se (From)',
      fromPlaceholder: 'jaise: Bhiti',
      toLabel: 'Kahan Tak (To)',
      toPlaceholder: 'jaise: Lucknow',
      oneWayLabel: 'One Way Price (₹)',
      roundTripLabel: 'Two Way / Round Trip Price (₹)',
      oneWayShort: 'One Way',
      roundTripShort: 'Round Trip',
      deleteConfirm: 'Kya ye saved route delete karein?',
      validation: {
        fromRequired: 'Shuru karne ki jagah likhein.',
        toRequired: 'Jaane ki jagah likhein.',
        priceRequired: 'Kam se kam ek price bharein (One Way ya Round Trip).',
        priceInvalid: 'Price 0 se kam nahi ho sakta.',
      },
    },
    bookings: {
      newButton: 'Nayi Booking',
      newTitle: 'Nayi Booking',
      editTitle: 'Booking Badlein',
      backToBookings: 'Bookings',
      emptyTitle: 'Abhi koi booking nahi hai',
      emptyDescription:
        'Apni pehli booking banayein — gaadi khali hai ya busy yeh apne aap check hoga.',
      noFilterTitle: 'Koi booking nahi mili',
      noFilterDescription: 'Search saaf karein ya doosra status filter chunein.',
      searchShort: 'Booking khojein',
      searchPlaceholder: 'Customer, gaadi, pickup ya drop se khojein...',
      allStatuses: 'Sabhi',
      startAtLabel: 'Trip Shuru',
      endAtLabel: 'Trip Khatam',
      journeyDateLabel: 'Yatra Shuru Tarikh',
      returnDateLabel: 'Wapsi Tarikh',
      bookingDateAutoLabel: 'Booking Tarikh',
      tripTypeLabel: 'Trip Type',
      oneWayTrip: 'One Way',
      roundTripLabel: 'Two Way',
      gstinOptionalLabel: 'Customer GSTIN (optional)',
      gstinPlaceholder: 'jaise: 09ABCDE1234F1Z5',
      customerPhoneSuggestHint: 'Phone number likhein ya purana customer chunein',
      selectVehicleTitle: 'Gaadi Chunein',
      freeVehiclesHint: 'Chuni hui tarikhon ke liye khali gaadiyan.',
      noFreeVehicles: 'Chuni tarikhon par koi bhi gaadi khali nahi hai.',
      busyVehiclesTitle: 'In tarikhon par busy gaadiyan',
      busyReasonPrefix: 'Busy',
      noActiveVehiclesLink: 'Pehle koi gaadi jodein ya chalu karein',
      customerSectionTitle: 'Customer',
      existingCustomerTab: 'Purana / Khojein',
      newCustomerTab: '+ Naya Customer',
      chooseCustomerPlaceholder: 'Customer chunein...',
      tripDetailsTitle: 'Trip & Route Details',
      applyRouteLabel: 'Saved Route se Bharein (optional)',
      chooseRoutePlaceholder: 'Saved route chunein...',
      pickupLabel: 'Kahan Se (Pickup)',
      pickupPlaceholder: 'jaise: Bhiti',
      dropLabel: 'Kahan Tak (Drop)',
      dropPlaceholder: 'jaise: Lucknow',
      statusLabel: 'Booking Status',
      fareSectionTitle: 'Kiraya & Rate',
      fareTypes: {
        per_km: 'Sirf KM Rate',
        base_km: 'Base + KM',
        fixed: 'Fixed Price',
      },
      rateLabel: 'Per KM Rate (₹)',
      minKmLabel: 'Minimum KM (optional)',
      basePriceLabel: 'Base Charge (₹)',
      freeKmLabel: 'Free KM Shamil',
      fixedPriceLabel: 'Fixed Kiraya (₹)',
      estimatedKmLabel: 'Kul KM',
      oneWayKmLabel: 'One-way KM',
      totalKmPreviewLabel: 'Billable KM',
      extrasTitle: 'Extra Charges, Discount & GST',
      optionalExtrasShow: 'Extra Charges, GST aur Note Dikhayein',
      optionalExtrasHide: 'Extra Options Chhupayein',
      driverChargeLabel: 'Driver Bhata (₹)',
      tollLabel: 'Toll (₹)',
      parkingLabel: 'Parking (₹)',
      nightHaltLabel: 'Night Halt (₹)',
      otherChargeNameLabel: 'Koi Aur Kharcha Naam',
      otherChargeNamePlaceholder: 'jaise: State Permit / Decoration',
      otherChargeAmountLabel: 'Rakam (₹)',
      discountLabel: 'Discount (₹)',
      gstToggleLabel: 'Is Booking par GST Lagayein',
      gstTypeLabel: 'GST Split',
      gstTypes: {
        cgst_sgst: 'CGST + SGST (aadha-aadha)',
        igst: 'IGST (bahari rajya)',
      },
      gstRateLabel: 'GST Rate (%)',
      gstAmountLabel: 'GST',
      subtotalLabel: 'Subtotal',
      noteLabel: 'Note (optional)',
      notePlaceholder: 'Shaadi ka time, raste ki baat, aadi...',
      advanceSectionTitle: 'Advance Payment (optional)',
      advanceAmountLabel: 'Advance Rakam (₹)',
      paymentModeLabel: 'Payment Tarika',
      advanceDateLabel: 'Advance Tarikh',
      paymentRefLabel: 'Reference / UPI ID (optional)',
      paymentRefPlaceholder: 'Txn ID, UPI ref, ya cheque no.',
      paymentNoteLabel: 'Payment Note',
      advanceDefaultNote: 'Advance',
      adjustsBillSwitchLabel: 'Total bill se advance ghatayein',
      adjustsBillYesHint: 'Haan — baki bacha paisa kam hoga',
      adjustsBillNoHint: 'Nahi — alag booking fee mana jayega (kiraya poora rahega)',
      liveTotalTitle: 'Kiraye ka Hisaab',
      kmLabel: 'Trip KM',
      baseFareLabel: 'Trip Kiraya',
      extrasLabel: 'Extra Charges',
      discountSummaryLabel: 'Discount',
      totalLabel: 'Kul Bill',
      advanceSummaryLabel: 'Advance',
      paidLabel: 'Mila Paisa',
      balanceLabel: 'Baki Bacha',
      saveBookingButton: 'Booking Save Karein',
      saveAndBillButton: 'Save Karein & Bill Banayein',
      pendingFilter: 'Bakaya Paisa',
      dateRangeFromLabel: 'Tarikh Se',
      dateRangeToLabel: 'Tarikh Tak',
      startTripButton: 'Trip Shuru Karein',
      completeTripButton: 'Trip Poori Karein',
      cancelledAdvanceRetained: 'Cancel, advance rakh liya gaya',
      cancelledNoRefundNote: 'Cancel par refund nahi hai. Mila paisa kamai mein rahega aur baki ₹0 hoga.',
      startedAtLabel: 'Trip Shuru Hui',
      completedAtLabel: 'Trip Poori Hui',
      fullyCompletedBadge: 'Poora Payment Ho Gaya',
      fullyCompletedDesc:
        'Poora paisa mil chuka hai. Baki ₹0 hai, isliye payment add button band hai.',
      billsShortcut: 'Saare Bills',
      paymentModes: {
        cash: 'Cash (Nagad)',
        upi: 'UPI',
        bank: 'Bank Transfer',
        card: 'Card',
        cheque: 'Cheque',
        other: 'Anya',
      },
      doubleBookingError:
        'Chuni hui tarikhon par yeh gaadi pehle se book hai.',
      startTripModal: {
        title: 'Trip Shuru Karein',
        subtitle: 'Booking "Chalu" ho jayegi aur shuru hone ka samay apne aap save hoga.',
        autoStartTimeNote: 'Shuru karne ki tarikh aur samay apne aap save hoga',
        startKmLabel: 'Shuru ka Meter Reading KM (optional)',
        noteLabel: 'Shuru Note (optional)',
        confirmButton: 'Trip Shuru Confirm Karein',
      },
      cancelModal: {
        title: 'Booking Cancel Karein',
        reasonLabel: 'Cancel Karne ki Wajah (optional)',
        reasonPlaceholder: 'jaise: Customer ne program aage badhaya',
        advanceRetainedWarning:
          'Mila hua paisa (₹{amount}) wapas nahi hoga — kamai mein darj rahega, baki ₹0 ho jayega, aur gaadi turant khali ho jayegi.',
        confirmButton: 'Cancel Confirm Karein',
      },
      deleteModal: {
        draftTitle: 'Booking / Draft Bill Delete Karein?',
        draftWarning:
          'Isse yeh booking, payment history aur draft bill hamesha ke liye delete ho jayenge.',
        finalizedTitle: 'Finalized Bill Warning!',
        finalizedWarning:
          'Is booking ka Final Bill ({billNumber}) ban chuka hai. Tax record ke liye ise delete ki jagah Cancel karna behtar hai.',
        recommendCancelNote: 'Phir bhi delete karna ho to niche bill number likhein:',
        typeBillNumberLabel: 'Confirm karne ke liye bill number likhein',
        typeBillNumberPlaceholder: 'jaise: ATT/2026-27/0001',
        confirmDeleteButton: 'Hamesha ke Liye Delete Karein',
        deleteBookingButton: 'Booking Delete Karein',
        cancelInsteadButton: 'Rakhein & Cancel Karein',
      },
      detail: {
        statusSection: 'Booking Status',
        meterSection: 'Meter Reading (Odometer)',
        startOdoLabel: 'Shuru Reading (km)',
        endOdoLabel: 'Wapsi Reading (km)',
        saveMeterButton: 'Reading Save Karein',
        meterSaved: 'Meter reading save ho gayi.',
        actualKmNote: 'Asli meter reading se hisaab ho raha hai',
        estimatedKmNote: 'Andaze ke KM se hisaab (asli KM ke liye dono reading bharein)',
        paymentsSection: 'Payments & Advance',
        addPaymentButton: 'Payment Jodein',
        fillFullBalanceButton: 'Poora baki bharein',
        paymentAmountLabel: 'Rakam (₹)',
        paymentDateLabel: 'Milne ki Tarikh',
        paymentNotePlaceholder: 'jaise: Advance, Baki Hisaab',
        noPaymentsYet: 'Abhi koi payment darj nahi hai.',
        deletePaymentConfirm: 'Kya yeh payment entry hatayein?',
        cancelBookingButton: 'Booking Cancel Karein',
        cancelBookingConfirm:
          'Kya yeh booking cancel karein? Cancel ke baad gaadi khali ho jayegi.',
        billButton: 'Bill Dekhein',
        backToBooking: 'Booking par Wapas',
        editButton: 'Booking Badlein',
        notFoundTitle: 'Booking nahi mili',
        notFoundDescription: 'Ho sakta hai yeh booking delete ho gayi ho.',
      },
      confirmation: {
        title: 'Booking Pakki Ho Gayi!',
        subtitle: 'Aapki gaadi ki booking aur schedule save ho gaya hai.',
        bookingIdLabel: 'Booking ID',
        copyIdButton: 'ID Copy Karein',
        copiedId: 'Copy Ho Gaya!',
        viewBookingButton: 'Booking Dekhein',
        viewInvoiceButton: 'Bill / Receipt Dekhein',
        newBookingButton: 'Nayi Booking',
        savedNotice: 'Booking detail aur payment hisaab surakshit save ho gaya hai.',
        receiptLinkTitle: 'Shareable Booking Receipt Link',
        copyLinkButton: 'Link Copy Karein',
        preparingReceiptLink: 'Receipt link taiyar ho raha hai...',
        shareWhatsappReceipt: 'WhatsApp Receipt',
        openReceiptButton: 'Receipt Kholein',
        receiptCopiedToast: 'Booking receipt link copy ho gaya',
        bookingReceiptTitle: 'Booking Receipt',
        carBookedLabel: 'Book Ki Gayi Gaadi',
        paymentSummaryTitle: 'Payment Details',
        receiptFooterNote:
          'Yeh receipt aapki gaadi ki pakki booking aur payment status batati hai.',
      },
      paymentSuccess: {
        title: 'Payment Save Ho Gaya!',
        subtitle: 'Baki balance aur bill summary update ho gayi hai.',
        paidNowLabel: 'Abhi Mila Paisa',
        remainingLabel: 'Baki Bacha Balance',
        doneButton: 'Theek Hai',
      },
      validation: {
        bookingDateRequired: 'Sahi booking tarikh chunein.',
        endAfterStart: 'Wapsi ki tarikh shuru ki tarikh se pehle nahi ho sakti.',
        vehicleRequired: 'Kripya ek khali gaadi chunein.',
        customerRequired: 'Kripya ek customer chunein.',
        customerNameRequired: 'Kripya naye customer ka naam likhein.',
        customerPhoneInvalid: 'Sahi 10 anko ka mobile number bharein.',
        pickupRequired: 'Kripya pickup ki jagah likhein.',
        nonNegativeNumber: 'Rakam aur KM 0 se kam nahi ho sakte.',
        endOdoLessThanStart: 'Wapsi meter reading shuru reading se kam nahi ho sakti.',
        paymentAmountInvalid: '0 se zyada payment rakam bharein.',
      },
    },
    calendar: {
      prevMonth: 'Pichla Mahina',
      nextMonth: 'Agla Mahina',
      todayButton: 'Aaj',
      weekdaysShort: ['Rav', 'Som', 'Man', 'Bud', 'Gur', 'Shu', 'Sha'],
      monthNames: [
        'January',
        'February',
        'March',
        'April',
        'May',
        'June',
        'July',
        'August',
        'September',
        'October',
        'November',
        'December',
      ],
      vehicleLegend: 'Gaadiyan',
      allVehiclesFilter: 'Sabhi Gaadiyan',
      statusLegendTitle: 'Status',
      advanceLabel: 'Advance',
      balanceLabel: 'Baki',
      fareTypeLabel: 'Kiraya Type',
      openBooking: 'Detail',
      viewBill: 'Bill',
      whatsappButton: 'WhatsApp',
      startTripButton: 'Trip Shuru',
      completeTripButton: 'Poori Karein',
      bookVehicleButton: 'Book Karein',
      selectedDayTitle: 'Chuni Tarikh',
      bookThisDate: 'Is Tarikh Par Book Karein',
      dayBookingsTitle: 'Bookings',
      noBookingsOnDay: 'Is tarikh par koi booking nahi hai.',
      freeVehiclesTitle: 'Khali Gaadiyan',
      noFreeVehiclesOnDay: 'Is tarikh par koi gaadi khali nahi hai.',
      enquiryLegendNote: 'Detail ke liye booking par tap ya hover karein',
      monthTripsLabel: 'Mahine ki Trips',
      bookedDaysLabel: 'Book Din',
      monthPendingLabel: 'Mahine ka Baki',
      busyVehiclesLabel: 'Busy',
      daysUnit: 'din',
    },
    home: {
      welcomePrefix: 'Swagat Hai',
      heroSubtitle: 'Apni bookings, gaadiyan aur hisaab aasaani se sambhalein',
      overviewShortTitle: 'Overview',
      businessOverviewTitle: 'Business Overview',
      overviewPeriodThisMonth: 'Is Mahine',
      overviewPeriodLast30Days: 'Pichle 30 Din',
      overviewPeriodAllTime: 'Ab Tak Kul',
      totalEarningsLabel: 'Kul Kamai',
      revenueShortLabel: 'Kamai',
      totalBookingsLabel: 'Kul Bookings',
      activeTripsLabel: 'Active Trips',
      tripsCompletedLabel: 'Poori Trips',
      allBookingsShortcut: 'Saari Bookings',
      todayBookingTitle: 'Aaj Ki Booking',
      newBookingCta: 'Nayi Booking',
      totalBilledLabel: 'Kul Bill',
      receivedLabel: 'Mila Paisa',
      pendingBalanceLabel: 'Baki Paisa',
      ongoingCountLabel: 'Chalu Trips',
      todayCountLabel: 'Aaj ki Trips',
      next7CountLabel: 'Agle 7 Din',
      ongoingNowTitle: 'Abhi Chalu Trips',
      noOngoingTrips: 'Abhi koi trip chalu nahi hai.',
      todayTitle: 'Aaj ki Trips',
      noTodayTrips: 'Aaj ke liye koi trip nahi hai.',
      next7Title: 'Aane Wali Bookings (Agle 7 Din)',
      noNext7Trips: 'Agle 7 din mein koi trip nahi hai.',
      latestBookingsTitle: 'Haal ki Bookings',
      pendingPaymentsTitle: 'Baki Payments',
      noPendingPayments: 'Abhi koi baki payment nahi hai.',
      addPaymentCta: 'Payment Jodein',
      expiryTitle: 'Documents Expiry Alert (Agle 30 Din)',
      allDocsOk: 'Sabhi chalu gaadiyon ke kagazat 30+ din tak sahi hain.',
      docTypes: {
        insurance: 'Insurance',
        puc: 'PUC',
        permit: 'Permit',
      },
      expiredAgo: '{days} din pehle expire',
      expiresToday: 'Aaj expire hoga',
      expiresIn: '{days} din mein expire',
      manageVehiclesLink: 'Kagazat Update Karein',
      addVehicleHintTitle: 'Apni pehli gaadi jodein',
      addVehicleHintDesc: 'Booking shuru karne ke liye Gaadiyan mein jakar Ertiga jaisi apni gaadi jodein.',
      goToVehicles: 'Gaadiyan Par Jayein',
      charts: {
        monthlyIncomeTitle: 'Mahine ki Kamai (6 Mahine)',
        receivedVsPendingTitle: 'Mila vs Baki',
        incomePerCarTitle: 'Har Gaadi ki Kamai',
        noChartData: 'Chart ke liye abhi payment data nahi hai.',
      },
    },
    settlement: {
      title: 'Trip Poori Karein & Hisaab',
      subtitle: 'KM, extra charges, advance aur final payment ek saath confirm karein.',
      backToBooking: 'Booking par Wapas',
      summaryTitle: 'Booking Detail',
      fareSectionTitle: 'Duri & Kiraya',
      startOdoOptionalLabel: 'Shuru KM (optional)',
      endOdoLabel: 'Wapsi KM (optional)',
      totalKmEditableLabel: 'Kul Billable KM',
      fuelIncludedNote: 'Fuel hamesha kiraye mein shamil rehta hai.',
      extrasSectionTitle: 'Extra Charges & Discount',
      addExtraButton: '+ Line Jodein',
      removeLine: 'Hatayein',
      otherChargeTitle: 'Koi Aur Charge',
      gstSectionTitle: 'GST Hisaab',
      gstProfileOffNote: 'Owner Profile mein GST band hai.',
      advanceSectionTitle: 'Advance Adjustment',
      noAdvanceText: 'Is booking par koi advance nahi liya gaya.',
      advanceDeductedLabel: 'Total Bill se Ghata',
      advanceNotDeductedLabel: 'Total Bill se Nahi Ghata',
      toggleAdjustHelp: 'Agar yeh advance bill se kam karna ho to ON karein.',
      amountPayableLabel: 'Dene Wala Total',
      paymentsNowTitle: 'Abhi Mila Payment',
      addPaymentRow: '+ Payment Entry Jodein',
      fillBalanceButton: 'Poora Baki Bharein',
      receivedNowLabel: 'Abhi Mila',
      totalReceivedLabel: 'Kul Mila',
      balancePendingLabel: 'Baki Bacha',
      paymentStatuses: {
        paid: 'Poora Mila',
        partly_paid: 'Aadha Mila',
        pending: 'Baki Hai',
        cancelled: 'Cancel',
      },
      saveAndCreateBillButton: 'Save Karein & Bill Banayein',
      saveCompletedLaterButton: 'Complete Save Karein (Bill Baad Mein)',
      savingSettlement: 'Hisaab save ho raha hai...',
    },
    bill: {
      title: 'Invoice / Bill',
      taxInvoiceTitle: 'Tax Invoice',
      billTitle: 'Bill',
      cancellationReceiptTitle: 'Cancellation Receipt',
      draftBadge: 'Draft',
      finalizedBadge: 'Final Bill',
      replacedBadge: 'Badla Gaya',
      gstinLabel: 'GSTIN',
      sacLabel: 'SAC',
      cgstLabel: 'CGST',
      sgstLabel: 'SGST',
      igstLabel: 'IGST',
      subtotalLabel: 'Subtotal',
      totalInWordsLabel: 'Shabdon Mein Kul',
      bookingDateLabel: 'Booking Tarikh',
      fuelLabel: 'Fuel',
      farePaidLabel: 'Kiraye ki payment',
      nonDeductedAdvanceNote: 'Bill se nahi ghata (alag rakha gaya)',
      fullyPaidBadge: 'Poora Paid',
      partlyPaidBadge: 'Aadha Paid',
      pendingBadge: 'Baki Hai',
      bankDetailsHeading: 'Bank Details',
      termsHeading: 'Shartein (Terms & Conditions)',
      printButton: 'Print Karein',
      downloadPdfButton: 'PDF Download',
      shareButton: 'Share Karein',
      shareCopied: 'Bill summary aur link copy ho gaya!',
      reprintButton: 'Reprint Bill',
      createRevisedButton: 'Naya Revised Bill Banayein',
      paymentReceiptButton: 'Payment Receipt',
      paymentReceiptTitle: 'Payment Receipt',
      finalizedReadOnlyBanner:
        'Yeh bill Final ho chuka hai. Aage rate ya profile badalne se purana bill nahi badlega.',
      replacedBanner:
        'Is bill ki jagah naya revised bill ban chuka hai; yeh record ke liye safe hai.',
      auditSectionTitle: 'Bill History & Badlav',
      finalizedAtLabel: 'Final Hone ka Samay',
      printCountLabel: 'Print Ginti',
      revisionReasonLabel: 'Badlav ki Wajah',
      reviseModal: {
        title: 'Revised Bill Banayein',
        desc: 'Purana bill Badla Gaya mark hoga aur naya bill number banega. Wajah likhna zaroori hai.',
        reasonLabel: 'Badlav ki Wajah',
        reasonPlaceholder: 'jaise: ₹200 toll joda ya customer GSTIN update kiya',
        confirmButton: 'Naya Bill Jari Karein',
        reasonRequired: 'Kripya revised bill ki wajah likhein.',
      },
      addLaterPaymentButton: 'Payment Jodein',
      deleteBillButton: 'Bill Delete Karein',
      billsList: {
        title: 'Bills & Invoices',
        subtitle: 'Customer, bill number, gaadi ya tarikh se bill khojein aur hisaab dekhein',
        navLabel: 'Bills',
        searchPlaceholder: 'Customer, bill number, gaadi ya tarikh khojein...',
        allFilter: 'Sabhi Bills',
        totalBilledLabel: 'Kul Bill Rakam',
        totalReceivedLabel: 'Kul Mila Paisa',
        totalPendingLabel: 'Kul Baki Paisa',
        emptyTitle: 'Abhi koi bill nahi bana hai',
        emptyDesc: 'Trip poori karke ya booking se bill banayein.',
        printsLabel: 'prints',
      },
      whatsappButton: 'WhatsApp',
      billNoLabel: 'Bill No.',
      billDateLabel: 'Bill Tarikh',
      phonePrefix: 'Ph:',
      billedToLabel: 'Customer',
      vehicleTripLabel: 'Gaadi & Yatra',
      vehicleLabel: 'Gaadi',
      tripDatesLabel: 'Trip Tarikh',
      routeLabel: 'Route',
      meterReadingLabel: 'Meter Reading',
      totalKmLabel: 'Duri',
      estimatedLabel: 'Andaz',
      actualLabel: 'Asli',
      chargesHeading: 'Kiraya & Charges',
      descriptionCol: 'Vivaran',
      amountCol: 'Rakam',
      fareLineLabel: 'Trip Kiraya',
      noExtrasLabel: 'Koi extra charge nahi',
      paymentsHeading: 'Payments',
      noPayments: 'Abhi koi payment nahi mila',
      notesLabel: 'Note',
      scanToPay: 'Baki dene ke liye UPI QR scan karein',
      upiPayeeLabel: 'Naam',
      upiIdLabel: 'UPI ID',
      amountDueLabel: 'Baki Dena Hai',
      paidInFull: 'Poora Paisa Mila',
      customerSign: 'Customer ke Sign',
      ownerSign: 'Owner / Authorized Sign',
      poweredBy: 'SafarBook',
      assigningBillNo: 'Bill number ban raha hai...',
      noCustomerPhoneHint:
        'Customer ka phone save nahi hai; WhatsApp contact chunein.',
      billTypeLabel: 'Bill Status',
      billCategories: {
        advance: 'Advance Bill',
        partial: 'Aadha Payment Bill',
        fully_completed: 'Poora Paid Bill',
        overdue: 'Overdue Bill (Samay Nikla)',
        pending: 'Baki Bill',
        cancelled: 'Cancel Receipt',
      },
      publicView: {
        invalidLinkTitle: 'Bill link nahi khul raha',
        invalidLinkDesc:
          'Yeh bill link galat ya purana ho sakta hai, ya database setup baki hai.',
        downloadAction: 'PDF Download / Print',
      },
    },
    accounts: {
      title: 'Khata & Accounts',
      subtitle: 'Kharcha jodein aur har gaadi ki mahine ki kamai-munafa dekhein',
      addExpenseButton: 'Kharcha Jodein',
      editExpenseTitle: 'Kharcha Badlein',
      newExpenseTitle: 'Naya Kharcha Jodein',
      monthLabel: 'Mahina',
      prevMonth: 'Pichla Mahina',
      nextMonth: 'Agla Mahina',
      receivedIncomeLabel: 'Mila Paisa (Kamai)',
      bookedFareLabel: 'Booked Kiraya',
      totalExpenseLabel: 'Kul Kharcha',
      netProfitLabel: 'Shuddh Munafa (Profit)',
      perVehicleTitle: 'Har Gaadi ka Mahina Hisaab',
      noVehiclesYet: 'Hisaab shuru karne ke liye pehle koi gaadi jodein.',
      expensesListTitle: 'Kharche',
      noExpensesMonth: 'Is mahine mein koi kharcha darj nahi hai.',
      allVehiclesFilter: 'Sabhi Gaadiyan',
      allTypesFilter: 'Sabhi Prakar',
      vehicleLabel: 'Gaadi',
      typeLabel: 'Kharcha Prakar',
      amountLabel: 'Rakam (₹)',
      spentOnLabel: 'Kharch Tarikh',
      noteLabel: 'Note (optional)',
      notePlaceholder: 'jaise: 20L diesel, oil change, driver kharcha',
      deleteConfirm: 'Kya yeh kharcha entry delete karein?',
      types: {
        petrol: 'Petrol',
        diesel: 'Diesel',
        cng: 'CNG',
        ev_charging: 'EV Charging',
        toll_tax: 'Toll Tax',
        driver_allowance: 'Driver Bhata',
        service: 'Gaadi Service',
        driver: 'Driver',
        insurance: 'Insurance',
        other: 'Anya',
      },
      validation: {
        vehicleRequired: 'Kripya gaadi chunein.',
        amountInvalid: 'Kharcha rakam 0 se zyada honi chahiye.',
        dateRequired: 'Kripya tarikh chunein.',
      },
    },
    settings: {
      title: 'Settings',
      subtitle: 'Bhasha, theme, routes, CSV backup aur logout',
      preferencesTitle: 'Bhasha & Theme',
      shortcutsTitle: 'Master Data & Profile',
      manageRoutesButton: 'Routes Sambhalein',
      manageRoutesDesc: 'Fixed one-way aur round-trip rate',
      editProfileButton: 'Owner Profile',
      editProfileDesc: 'Business naam, phone, garage & UPI ID',
      backupTitle: 'CSV Backup Download',
      backupDescription:
        'Excel ya Google Sheets mein kholne ke liye CSV backup download karein. Hafte mein ek baar backup lena safe rehta hai.',
      downloadCsvButton: 'CSV Download',
      downloadingLabel: 'Download ho raha hai...',
      downloadAllButton: 'Sabhi Tables Download Karein',
      downloadedMessage: '{table} download ho gaya ({count} rows).',
      tables: {
        booking_vehicles:'Booking ki gaadiyan',bills:'Bills',bill_sequences:'Bill numbers',receipt_sequences:'Receipt numbers',invoice_adjustments:'Bill adjustments',audit_logs:'Activity log',
        profiles: 'Profile',
        vehicles: 'Gaadiyan',
        customers: 'Customers',
        routes: 'Routes',
        bookings: 'Bookings',
        payments: 'Payments',
        expenses: 'Kharche',
      },
      notifications: {
        title: 'Trip & Payment Alerts',
        desc: 'Aaj ki trips, baki payments aur gaadi kagazat expiry ke samay par alerts payein.',
        enableButton: 'Alerts Chalu Karein',
        enabledBadge: 'Alerts Chalu Hain',
        deniedHint:
          'Browser settings mein notification block hai. SafarBook ke liye notification allow karein.',
        unsupportedHint: 'Is device par browser notification support nahi hai.',
        testButton: 'Test Alert Bhejein',
        testTitle: 'SafarBook Alerts Chalu Hain',
        testBody: 'Ab aapko trips, baki bills aur kagazat expiry ke alerts milenge.',
        bannerTitle: 'Trip aur payment alerts chalu karein',
        bannerDesc: 'Aaj ki trip, baki paisa aur gaadi kagazat expiry ki yaad dilane ke liye alerts ON karein.',
        notNow: 'Abhi Nahi',
        sheetTitle: 'Notifications',
        allClearText: 'Sab badhiya! Abhi koi baki payment, trip ya expiry alert nahi hai.',
        manageAlertsLink: 'Notification Settings',
        overdueTag: 'Samay Nikla',
      },
      logoutTitle: 'Account Session',
    },
    bookingV3: {
      steps: {
        customer: 'Customer',
        schedule: 'Schedule',
        vehicleRoute: 'Gaadi & Route',
        pricing: 'Kiraya',
        advancePayment: 'Advance & Fee',
        reviewConfirm: 'Review & Confirm',
      },
      actions: {
        previous: 'Piche',
        previousShort: 'Piche',
        next: 'Aage Badhein',
        saveDraft: 'Draft Save Karein',
        saveDraftShort: 'Draft',
        confirmBooking: 'Booking Pakki Karein',
        confirmBookingShort: 'Pakki Karein',
        editDetails: 'Badlav Karein',
        recoverDraftTitle: 'Adhoori booking draft mili',
        recoverDraftBody: 'Pichli adhoori booking wapas load karein ya hata dein.',
        restoreDraft: 'Draft Load Karein',
        discardDraft: 'Hatayein',
        recordPayment: 'Payment Darj Karein',
        recordPaymentShort: 'Payment',
        startJourney: 'Yatra Shuru Karein',
        startJourneyShort: 'Trip Shuru',
        completeJourney: 'Yatra Poori Karein',
        completeJourneyShort: 'Trip Poori',
        reschedule: 'Tarikh Badlein',
        addExpense: 'Kharcha Jodein',
        adjustInvoice: 'Bill Adjust Karein',
        issueRefund: 'Refund Dein',
        reverseTransaction: 'Entry Reverse Karein',
        viewReceipt: 'Receipt Dekhein',
        downloadConfirmation: 'Booking Confirmation & Advance Receipt',
        sendReminderWhatsApp: 'WhatsApp Reminder',
      },
      statuses: {
        booking: { draft: 'Draft', confirmed: 'Confirm', cancelled: 'Cancel' },
        journey: {
          not_started: 'Shuru Nahi Hui',
          in_progress: 'Trip Chalu Hai',
          completed: 'Poori Hui',
          cancelled: 'Cancel',
        },
        payment: {
          unpaid: 'Baki Hai (Unpaid)',
          partially_paid: 'Aadha Mila',
          fully_paid: 'Poora Mila',
          overpaid: 'Zyada Mila',
          refund_due: 'Refund Baki',
          refunded: 'Refund Ho Gaya',
        },
        invoice: {
          not_generated: 'Abhi Nahi Bana',
          draft: 'Draft',
          finalized: 'Final Bill',
          adjusted: 'Adjusted',
          cancelled: 'Cancel',
        },
        operational: {
          draft: 'Draft',
          upcoming: 'Aane Wali Trip',
          today_journey: 'Aaj ki Trip',
          in_progress: 'Trip Chalu Hai',
          overdue_completion: 'Wapsi Tarikh Nikli — Poori Confirm Karein',
          completed: 'Poori Hui',
          payment_pending: 'Payment Baki Hai',
          overpaid: 'Zyada Paisa / Refund Baki',
          cancelled: 'Cancel',
        },
      },
      fields: {
        bookingId: 'Booking ID',
        bookingDate: 'Booking Tarikh',
        journeyDate: 'Yatra Shuru Tarikh',
        journeyTime: 'Shuru Time',
        returnDate: 'Wapsi Tarikh',
        returnTime: 'Wapsi Time',
        returnTimeUnknown: 'Wapsi tarikh abhi tay nahi hai',
        returnUnknownWarning:
          'Wapsi tarikh khuli hai. Update hone tak yeh gaadi shuru tarikh se block rahegi.',
        alternateMobile: 'Doosra Mobile (optional)',
        customerNotes: 'Customer Note (optional)',
        journeyType: { local: 'Local', one_way: 'One Way', two_way: 'Two Way' },
        vehicleStartLocation: 'Garage / Shuru Jagah (optional)',
        viaStops: 'Raste ke Stop (Via)',
        addStop: 'Stop Jodein',
        stopPlaceholder: 'jaise: Ayodhya Bypass',
        distanceModeOneWay: 'One-Way Duri',
        distanceModeTotal: 'Aane-Jaane ki Kul KM',
        enteredDistanceKm: 'Route Duri (KM)',
        repositioningKm: 'Garage se Pickup KM (optional)',
        chargeableDistanceKm: 'Billable Duri',
        waitingCharges: 'Waiting Charges (₹)',
        extraKm: 'Extra KM',
        extraKmCharges: 'Extra KM Charges (₹)',
        discountTypeFixed: 'Fixed (₹)',
        discountTypePercent: 'Percentage (%)',
        estimatedFare: 'Estimated Kiraya',
        finalApprovedFare: 'Final Pakka Kiraya',
        fareChangeReason: 'Kiraya Badalne ki Wajah',
        paymentDueDate: 'Baki Payment Last Tarikh (optional)',
        openingOdometer: 'Shuru Meter (km)',
        closingOdometer: 'Wapsi Meter (km)',
        actualDistance: 'Asli Duri (km)',
        journeyStartLocation: 'Asli Shuru Jagah',
        journeyNotes: 'Trip Notes',
        recoverableFromCustomer: 'Customer se lena hai (bill extra mein jodein)',
        approveFixedExtra: 'Owner manzoori: fixed kiraye mein extra jodein',
      },
      advanceOptions: {
        title: 'Advance & Booking Fee',
        noneTitle: 'Bina Advance',
        noneDesc: '₹0 advance par abhi booking confirm karein.',
        adjustableTitle: 'Kiraye mein Katne Wala Advance',
        adjustableDesc: 'Final bill ke trip kiraye se seedha kam hoga.',
        bookingFeeTitle: 'Alag Booking Fee',
        bookingFeeDesc: 'Gaadi block karne ka fee — kiraye se nahi katega.',
        bothToggleLabel: 'Advance + Alag Booking Fee Dono',
        bookingFeeAmountLabel: 'Alag Booking Fee Dena Hai (₹)',
        bookingFeeReceivedLabel: 'Abhi Mili Booking Fee (₹)',
        adjustableAdvanceAmountLabel: 'Abhi Mila Adjustable Advance (₹)',
        bookingFeeNotice:
          'Yeh trip kiraye ke alawa fee hai aur iski alag receipt banegi.',
      },
      paymentCategories: {
        adjustable_advance: 'Adjustable Booking Advance',
        booking_fee: 'Alag Booking Fee (Kategi Nahi)',
        pre_journey: 'Trip se Pehle Payment',
        during_journey: 'Trip ke Dauran Payment',
        completion: 'Trip Poori Hone par Payment',
        partial_payment: 'Aadha / Kist Payment',
        balance_settlement: 'Baki Hisaab Settlement',
        refund: 'Refund Diya Gaya',
        reversal: 'Payment Reversal',
      },
      paymentAllocations: {
        fare: 'Trip Kiraya',
        booking_fee: 'Alag Booking Fee',
      },
      quickPayButtons: {
        fullBalance: 'Poora Baki Bharein',
        partialPayment: 'Kist / Aadha Payment',
        bookingFeePayment: 'Booking Fee Darj Karein',
      },
      sections: {
        headerStatus: 'Booking & Status',
        financialOverview: 'Hisaab Overview',
        customerInfo: 'Customer Jaankari',
        journeySchedule: 'Trip Tarikh Schedule',
        vehicleRoute: 'Gaadi & Route',
        fareBreakdown: 'Kiraye ka Poora Hisaab',
        paymentHistory: 'Payment History & Receipts',
        journeyExpenses: 'Trip Kharcha & Munafa',
        invoiceReceipts: 'Bill & Receipts',
        activityTimeline: 'Activity Timeline',
        customerLedger: 'Customer Khata Statement',
      },
      sync: {
        offlineNotice: 'Offline mode — badlav save hain, net aane par sync honge.',
        pendingBanner: 'entries sync hone baki hain',
        syncNow: 'Abhi Sync Karein',
        conflictBanner: 'Sync mein gaadi tarikh takrav mila',
      },
      reports: {
        earnedRevenue: 'Kamai (Bina GST)',
        bookedValue: 'Kul Book Value',
        cashReceived: 'Asli Mila Cash/UPI',
        receivables: 'Lene Wala Baki',
        bookingFeeRevenue: 'Booking Fee Kamai',
        adjustableAdvances: 'Adjustable Advance',
        journeyExpenses: 'Trip Kharcha',
        netProfit: 'Shuddh Munafa',
        refunds: 'Refunds',
        availableFleet: 'Khali Gaadiyan',
        exportCsv: 'CSV Download',
        generalFleetExpense: 'Aam Gaadi Kharcha',
        monthView: 'Mahina',
        weekView: 'Hafta',
        dayView: 'Din',
        daily: 'Rozana',
        weekly: 'Haftawar',
        monthly: 'Mahina',
        yearly: 'Saalana',
        custom: 'Custom Tarikh',
        moreMetrics: 'Kamai & Advance Detail',
        hideMetrics: 'Detail Chhupayein',
      },
      wizard: {
        existingFound: 'Purana customer:',
        useExisting: 'Yahi Chunein',
        dateAvailabilityTitle: 'Gaadi Availability (Tarikh Wise)',
        dateAvailableTag: 'Khali',
        dateBusyTag: 'Busy',
        allBusyAlert: 'Chuni tarikhon par koi gaadi khali nahi hai. Kripya upar tarikh badlein.',
        allAvailableOnDate: 'Sabhi chalu gaadiyan khali hain',
        upcomingBookedTitle: 'Pehle se Book Tarikhein',
        noUpcomingBookings: 'Aane wali koi booking nahi hai — sab gaadiyan khali hain.',
        overlapConflictTag: 'Chuni tarikh se takrav',
        availableCount: '{count} khali',
        addExtraVehicle: 'Ek aur gaadi jodein',
        repositioningHint: 'Ek baar judegi (Two Way mein dugni nahi hogi)',
        modelHintBaseKm: 'Base + Extra KM',
        modelHintPerKm: 'Duri × Rate',
        modelHintFixed: 'Fixed Tay Kiraya',
        extraChargesToggle: 'Extra Charges',
        discountToggle: 'Discount (Chhoot)',
        gstToggle: 'GST',
        gstOffTag: 'Band',
        bifurcatedSummaryTitle: 'Kiraye ka Poora Detail',
        baseFareComponent: 'Base Kiraya',
        freeKmIncludedTag: '{km} km free shamil',
        distanceChargeComponent: 'Duri Charge',
        minKmAppliedTag: 'Kam se kam {km} km lagu',
        fixedFareComponent: 'Fixed Tay Kiraya',
        tripFareSubtotal: 'Mool Trip Kiraya',
        extraChargesSubtotal: 'Extra Charges Kul',
        taxableSubtotal: 'Tax Lagne Wali Rakam',
        journeyFareTotal: 'Trip Kiraya Total',
        bookingFeeSeparate: 'Alag Booking Fee',
        grandTotalPayable: 'Kul Dene Wala Total',
        editPaymentsNote:
          'Purane payments Booking Details mein hain. Niche Booking Fee ya last tarikh badal sakte hain.',
        reviewCustomer: 'Customer',
        reviewVehicle: 'Gaadi',
        reviewRoute: 'Route & Duri',
        reviewModel: 'Kiraya Model',
        reviewPaymentMode: 'Payment Tarika',
        confirmNote:
          'Confirm karte hi gaadi book ho jayegi aur Booking Confirmation ban jayega. Final Bill trip poori hone par banega.',
      },
      detailLabels: {
        bookingStatus: 'Booking',
        journeyStatus: 'Trip',
        paymentStatus: 'Payment',
        invoiceStatus: 'Bill',
        totalReceived: 'Kul Mila Paisa',
        outstandingBalance: 'Baki Bacha Paisa',
        excessRefundDue: 'Zyada Mila / Refund Baki',
        paidTag: 'Mila',
        paymentProgress: 'Payment Progress',
        scheduledTrip: 'Tay Trip Tarikh',
        actualStart: 'Asli Shuruaat',
        actualReturn: 'Asli Wapsi',
        vehiclesHeading: 'Gaadi',
        journeyTypeLabel: 'Trip Type',
        routeLabel: 'Route',
        chargeableLabel: 'Billable KM',
        originalEstimatedFare: 'Shuru ka Estimated Kiraya',
        additionalCharges: 'Extra Charges',
        separateNonAdjustableFee: 'Alag Booking Fee (Kiraye se Nahi Kategi)',
        grandTotalPayable: 'Kul Dene Wala Total',
        journeyExpenses: 'Trip Kharcha',
        journeyProfit: 'Trip Munafa (Bina GST Kamai − Kharcha)',
        separateFeeInvoiceLink: 'Alag Booking Fee Receipt / Bill',
        receiptDate: 'Tarikh',
        receiptCategory: 'Category',
        receiptAllocation: 'Kis Mad Mein',
        receiptMethod: 'Tarika',
        receiptAmount: 'Rakam',
      },
    },
  },
};

// Shared labels for the mobile shell and owner actions, in en / hi / hinglish order.
const ownerLabels = {
 completed:['Completed','पूरा हुआ','Poora hua'],
 reversed:['Reversed','उलटा गया','Reverse hua'],
 pending_sync:['Sync pending','सिंक बाकी','Sync baaki'],
 failed:['Failed','असफल','Fail hua'],
 draft:['Draft','ड्राफ्ट','Draft'],
 finalized:['Finalized','जारी','Final bill'],
 adjusted:['Adjusted','समायोजित','Adjusted'],
 replaced:['Replaced','बदला गया','Replace hua'],
 cancelled:['Cancelled','रद्द','Cancel hua'],
 credit_note:['Credit note','क्रेडिट नोट','Credit note'],
 debit_note:['Debit note','डेबिट नोट','Debit note'],
 fare_revision:['Fare revision','किराया संशोधन','Kiraya badla'],
 cancellation_retention:['Cancellation retention','रद्द होने पर रखी राशि','Cancel par rakhi rakam'],
 manage: ['Manage booking','बुकिंग प्रबंधन','Booking manage karein'],
 archive: ['Archive booking','संग्रह में रखें','Archive karein'],
 archived:['Archived','संग्रह','Archived'],
 restore:['Restore booking','बुकिंग वापस लाएँ','Booking restore karein'],
 archiveHint:['Hide from the booking list. Vehicle reservations, reminders and accounts stay unchanged.','सूची से छिपाएँ। वाहन आरक्षण, रिमाइंडर और हिसाब नहीं बदलेंगे।','List se hatayein. Gaadi ka slot, reminders aur hisaab wahi rahenge.'],
 restoreHint:['Return this trip to the normal list with its original status.','पुरानी स्थिति के साथ सूची में वापस लाएँ।','Purane status ke saath list mein wapas laayein.'],
 cancelledHint:['Release the vehicle and review refunds. Keep payment history.','वाहन खाली करें और रिफंड देखें। भुगतान इतिहास सुरक्षित रहेगा।','Gaadi free karein aur refund check karein. History safe rahegi.'],
 remove:['Permanent delete','हमेशा के लिए हटाएँ','Hamesha ke liye delete'],
 review:['Review linked records','जुड़े रिकॉर्ड देखें','Linked records dekhein'],
 mistake:['Incorrect entry','गलत एंट्री','Galat entry'],
 test:['Test booking','टेस्ट बुकिंग','Test booking'],
 reason:['Why remove this booking?','बुकिंग क्यों हटाएँ?','Delete kyun karna hai?'],
 warn:['For test or mistaken entries only. This removes the booking, its payments, expenses, vehicle slots and unissued documents. It does not send a refund. No undo.','केवल टेस्ट या गलत एंट्री के लिए। बुकिंग, भुगतान, खर्च, वाहन स्लॉट व जारी न हुए दस्तावेज़ हमेशा के लिए हटेंगे। पैसे वापस नहीं भेजे जाएँगे।','Sirf test ya galat entry ke liye. Booking, payments, expenses, slots aur unissued bills hamesha ke liye hatenge. Refund nahi bheja jayega.'],
 issued:['Invoice or correction history is protected. Archive this booking instead.','बिल या संशोधन इतिहास सुरक्षित है। बुकिंग संग्रह में रखें।','Invoice ya correction history protected hai. Archive karein.'],
 pending:['Resolve pending refunds and offline entries first.','पहले लंबित रिफंड और ऑफलाइन एंट्री पूरी करें।','Pehle pending refunds aur offline entries sync karein.'],
 ongoing:['An active trip cannot be deleted.','चल रही यात्रा नहीं हटा सकते।','Chalti trip delete nahi hogi.'],
 linked:['Another transaction depends on this record.','दूसरा लेन-देन इस रिकॉर्ड से जुड़ा है।','Dusri transaction is entry se linked hai.'],
 verify:['Sign in with Google again, then reopen this booking within 10 minutes.','Google से फिर साइन इन करके 10 मिनट में बुकिंग दोबारा खोलें।','Google se phir sign in karke 10 minute mein booking dobara kholein.'],
 google:['Verify with Google','Google से सत्यापित करें','Google se verify karein'],
 term:['I reviewed the records and confirm this is a test or mistaken entry.','मैंने रिकॉर्ड जाँचे हैं। यह टेस्ट या गलत एंट्री है।','Maine records check kiye hain. Ye test ya galat entry hai.'],
 next:['Continue to final check','अंतिम जाँच करें','Final check karein'],
 type:['Type this booking reference to delete','हटाने के लिए यह बुकिंग नंबर लिखें','Delete ke liye yeh booking number likhein'],
 reload:['Review expired or records changed. Reload the booking and check again.','रिकॉर्ड बदल गए या समय पूरा हुआ। दोबारा जाँचें।','Time khatam ya records badal gaye. Dobara check karein.'],
 unavailable:['Connect to the internet and check migration 005. Nothing will be deleted from this screen without verification.','इंटरनेट और माइग्रेशन 005 जाँचें। बिना सत्यापन रिकॉर्ड नहीं हटेंगे।','Internet aur migration 005 check karein. Verification zaroori hai.'],
 uncertain:['Update not verified. Check the booking online before retrying.','बदलाव की पुष्टि नहीं हुई। फिर प्रयास से पहले ऑनलाइन जाँचें।','Update confirm nahi hua. Retry se pehle online check karein.'],
 removed:['Booking permanently deleted','बुकिंग हटा दी गई','Booking delete ho gayi'],
 changed:['Booking list updated','बुकिंग सूची अपडेट हुई','Booking list update ho gayi'],
 bill:['Fare total','कुल किराया','Total kiraya'],
 received:['Net received','कुल प्राप्त','Net mila'],
 balance:['Balance due','बकाया','Baaki'],
 payments:['Payments','भुगतान','Payments'],
 expenses:['Expenses','खर्च','Kharche'],
 documents:['Bills','बिल','Bills'],
 adjustments:['Corrections','संशोधन','Corrections'],
 today:['Today','आज','Aaj'],
 new:['New','नया','Naya'],
 upNext:['Up next','आगे की यात्राएँ','Agli trips'],
 trip:['Next trip','अगली यात्रा','Agli trip'],
 active:['On the road','यात्रा जारी','Trip jaari hai'],
 money:['Overview','सारांश','Hisaab'],
 edited:['Booking updated','बुकिंग अपडेट हुई','Booking update hui'],
 step:['Step','चरण','Step'],
 success:['Confirmed','पुष्टि हुई','Confirmed'],
 dueHint:['Archive keeps outstanding payments in reports.','संग्रह की बकाया राशि रिपोर्ट में शामिल है।','Archived payments reports mein rahenge.'],
} as const;
export function mobileText(lang:Language) {
 const i=lang==='hi'?1:lang==='hinglish'?2:0;
 return (key:keyof typeof ownerLabels)=>ownerLabels[key][i];
}

export function mapLabels(lang:string){
 const t=(en:string,hi:string,mix=en)=>lang==='hi'?hi:lang==='hinglish'?mix:en
 return {
 activate:t('Map key needed · Tap for setup','मैप कुंजी चाहिए · सेटअप देखें','Map key chahiye · Setup dekhein'),
 title:t('Plan on map','मैप पर रूट चुनें','Map par route chunein'),
 hint:t('Choose pins for automatic road distance','पिन चुनें और दूरी पाएँ','Pins se road distance paayein'),
 setup:t('Set VITE_GEOAPIFY_API_KEY to activate maps. Manual entry is available.','मैप के लिए VITE_GEOAPIFY_API_KEY सेट करें। मैनुअल एंट्री उपलब्ध है।','Map ke liye VITE_GEOAPIFY_API_KEY set karein. Manual entry available hai.'),
 pickup:t('Pickup','पिकअप'),drop:t('Drop','ड्रॉप'),via:t('Via','पड़ाव'),
 search:t('Search a place or landmark','जगह या लैंडमार्क खोजें','Jagah ya landmark khojein'),
 gps:t('My location','मेरी लोकेशन','Meri location'),close:t('Close','बंद करें'),
 pin:t('Tap the map or use the centre','मैप पर टैप करें या बीच का बिंदु चुनें','Map par tap karein ya centre chunein'),
 centre:t('Use centre','बीच का बिंदु चुनें','Centre chunein'),
 next:t('Next pin','अगला पिन','Agla pin'),apply:t('Use this route','रूट चुनें','Route chunein'),
 fail:t('Could not load. Check connection or map key and retry.','कनेक्शन या मैप कुंजी जाँचकर फिर कोशिश करें।','Connection aur map key check karke retry karein.'),
 noGPS:t('Location unavailable. Allow GPS or tap the map.','GPS की अनुमति दें या मैप पर टैप करें।','GPS allow karein ya map par tap karein.'),
 empty:t('No match. Tap the map instead.','जगह नहीं मिली। मैप पर टैप करें।','Jagah nahi mili. Map par tap karein.'),
 routeError:t('No route. Check pins, connection and key.','रूट नहीं मिला। पिन, इंटरनेट और कुंजी जाँचें।','Route nahi mila. Pins, internet aur key check karein.'),
 retry:t('Retry','फिर प्रयास करें'),one:t('One way','एक तरफ़','Ek taraf'),saved:t('Saved & recent','सेव की गई और हाल की जगहें','Saved aur recent'),
 swap:t('Reverse route','रूट उलटें','Route ulta karein'),remove:t('Remove stop','पड़ाव हटाएँ','Stop hatayein'),
 navigate:t('Open in Google Maps','Google Maps में खोलें','Google Maps mein kholein'),
 share:t('Share pins','पिन साझा करें','Pins share karein'),busy:t('Loading…','लोड हो रहा है…'),
 favorite:t('Favourite','पसंदीदा'),label:t('Location name','जगह का नाम','Jagah ka naam'),
 stale:t('Route changed. Enter KM again or choose pins.','रूट बदला। दूरी फिर भरें या पिन चुनें।','Route badla. KM dobara bharein ya pins chunein.'),
 mapEstimate:t('Map estimate','मैप का अनुमान'),manual:t('Manual KM','मैनुअल दूरी'),
 }
}

export function lifecycle(lang:string) {
  const l=(en:string,hi:string,mix:string)=>lang==='hi'?hi:lang==='hinglish'?mix:en;
  return {
    start:l('Start the journey first.','पहले यात्रा शुरू करें।','Pehle trip start karein.'),
    time:l('Check actual times. Return must follow departure and neither can be in the future.','वास्तविक समय जाँचें। वापसी प्रस्थान के बाद हो और भविष्य में न हो।','Start aur return time check karein. Future time allowed nahi hai.'),
    approve:l('Approve final charges and end journey?','अंतिम किराया स्वीकार करके यात्रा पूरी करें?','Final fare approve karke trip end karein?'),
    issue:l('Issue invoice','इनवॉइस जारी करें','Invoice issue karein'),
    lock:l('Check the amount. Issuing locks this invoice.','राशि जाँचें। जारी करने पर इनवॉइस लॉक हो जाएगा।','Amount check karein. Invoice lock ho jayega.'),
    end:l('Final invoice available after trip completion and fare approval.','यात्रा पूरी होने और किराया स्वीकृत होने पर अंतिम बिल उपलब्ध होगा।','Trip complete aur fare approve hone par final bill milega.'),
    upcoming:l('Upcoming collection','आगामी वसूली','Upcoming collection'),
    void:l('Void premature invoice','समय से पहले जारी बिल निरस्त करें','Galat early invoice void karein'),
    reason:l('Reason for voiding (5–300 characters)','निरस्त करने का कारण (5–300 अक्षर)','Void karne ka reason (5–300 characters)'),
    number:l('Enter the invoice number to confirm. History stays saved.','पुष्टि के लिए बिल नंबर लिखें। इतिहास सुरक्षित रहेगा।','Bill number likhein. History safe rahegi.'),
    gap:l('Booking and invoice amounts differ. Check fees, extras and corrections.','बुकिंग और बिल की राशि अलग है। शुल्क और संशोधन जाँचें।','Booking aur bill amount alag hain. Fees, extras aur corrections check karein.'),
    archive:l('Cancel or complete before archiving.','संग्रह से पहले बुकिंग रद्द या पूरी करें।','Archive se pehle cancel ya complete karein.'),
    review:l('Review invoices','बिल जाँचें','Invoices check karein'),
    draft:l('Invoice preview','बिल पूर्वावलोकन','Invoice preview')
  }
}

export const workspaceCopy = {
  en: {car:'Name, number or fuel',route:'Pickup or destination',online:'Online bookings',site:'Website, QR and UPI review',alerts:'Alerts',display:'Display',backup:'Backup',empty:'No matches found.',confirm:'Confirm',ok:'OK'},
  hi: {car:'नाम, नंबर या ईंधन',route:'पिकअप या गंतव्य',online:'ऑनलाइन बुकिंग',site:'वेबसाइट, QR और UPI जाँच',alerts:'सूचनाएँ',display:'भाषा और थीम',backup:'बैकअप',empty:'कोई परिणाम नहीं मिला।',confirm:'पुष्टि करें',ok:'ठीक है'},
  hinglish: {car:'Naam, number ya fuel',route:'Pickup ya destination',online:'Online bookings',site:'Website, QR aur UPI verification',alerts:'Alerts',display:'Display',backup:'Backup',empty:'Koi match nahi mila.',confirm:'Confirm karein',ok:'OK'}
} as const;

const payEn={
 method:'Payment method',manual:'Manual UPI',instant:'Automatic confirmation after verification',utr:'Pay by QR or UPI app and enter the 12-digit UTR',demo:'Test payment only. No money moves and no car is booked.',
 advance:'advance',ready:'Advance to reserve your car',pending:'Checking your payment',paid:'Booking confirmed',failed:'Payment unsuccessful',test:'Test completed',review:'Payment needs review',refunded:'Refund recorded',cancel:'Booking cancelled',cancelHint:'Contact the operator for refund details.',expired:'Payment window closed',noPay:'Do not pay. Start again to check availability.',
 fare:'Estimated fare',balance:'After advance',open:'Opening Paytm…',pay:'Pay via Paytm',hint:'You’ll continue to Paytm. Check the merchant name and amount. Enter your UPI PIN only in your UPI app.',
 error:'Could not verify payment. Refresh status before trying again. If debited, contact the operator with your order ID.',
 receipt:'Open booking receipt',invoice:'Final invoice',restart:'Check availability again',breakdown:'Fare details & terms',refresh:'Refresh',track:'Copy tracking link',
 notes:{ready:'',pending:'Please don’t pay twice. We will check with Paytm automatically. Save your tracking link.',paid:'Your advance is included in the fare.',failed:'If your account was debited, contact the operator before trying again.',review:'No booking was confirmed. Contact the operator with your order ID to resolve the payment. Do not pay again.',test:'Sandbox only. This is not a booking.',refunded:'The operator recorded a refund. Check with your bank.'},
 title:'Automatic payments',text:'Collect a 5% advance with Paytm. Manual UPI remains available.',off:'OFF',setup:'Ask the administrator to link your approved Paytm gateway account. Keep your merchant key private.',copyId:'Copy owner ID',disable:'Turn off Paytm',enable:'Enable Paytm',orders:'Recent orders',empty:'No Paytm activity yet.',check:'Check with Paytm',refundNote:'First complete the refund in Paytm. This action only records its reference.',refundRef:'Refund reference',refundCheck:'I checked the completed refund in Paytm',record:'Record refund',close:'Cancel',verified:'Payment verified',loading:'Loading payments…',deskError:'Check approval, merchant configuration and migration 015. Refresh before retrying.'
}
export const payText:Record<Language,typeof payEn>={
 en:payEn,
 hinglish:{...payEn,method:'Payment ka tarika',instant:'Verification ke baad automatic confirmation',utr:'UPI se pay karke 12 digit UTR daalein',ready:'Car reserve karne ka advance',pending:'Payment check ho rahi hai',paid:'Booking confirm ho gayi',balance:'Advance ke baad',fare:'Estimated kiraya',pay:'Paytm se pay karein',review:'Payment review zaroori hai',noPay:'Abhi payment mat karein. Availability dobara check karein.',notes:{...payEn.notes,pending:'Dobara payment mat karein. Paytm se status check ho raha hai.',paid:'Advance kiraye mein adjust ho gaya hai.'}},
 hi:{method:'भुगतान का तरीका',manual:'मैन्युअल UPI',instant:'जाँच के बाद बुकिंग अपने आप पक्की होगी',utr:'QR या UPI ऐप से भुगतान करके 12 अंक का UTR भरें',demo:'यह केवल परीक्षण है। पैसे नहीं कटेंगे और कार बुक नहीं होगी।',
 advance:'अग्रिम',ready:'कार आरक्षित करने का अग्रिम',pending:'भुगतान की जाँच हो रही है',paid:'बुकिंग पक्की हुई',failed:'भुगतान विफल',test:'परीक्षण पूरा हुआ',review:'भुगतान की जाँच ज़रूरी है',refunded:'रिफंड दर्ज',cancel:'बुकिंग रद्द',cancelHint:'रिफंड की जानकारी के लिए संचालक से संपर्क करें।',expired:'भुगतान का समय समाप्त',noPay:'भुगतान न करें। उपलब्धता फिर जाँचें।',
 fare:'अनुमानित किराया',balance:'अग्रिम के बाद',open:'Paytm खुल रहा है…',pay:'Paytm से भुगतान',hint:'Paytm में नाम और राशि जाँचें। UPI पिन केवल अपने UPI ऐप में डालें।',error:'स्थिति फिर जाँचें। अगर पैसे कटे हैं तो ऑर्डर आईडी के साथ संचालक से संपर्क करें।',receipt:'बुकिंग रसीद',invoice:'अंतिम बिल',restart:'उपलब्धता फिर जाँचें',breakdown:'किराया और शर्तें',refresh:'फिर जाँचें',track:'लिंक कॉपी करें',
 notes:{ready:'',pending:'दोबारा भुगतान न करें। Paytm से स्थिति जाँची जा रही है। लिंक सहेजें।',paid:'अग्रिम राशि किराये में शामिल है।',failed:'पैसे कटने पर दोबारा भुगतान से पहले संचालक से संपर्क करें।',review:'बुकिंग पक्की नहीं हुई। दोबारा भुगतान न करें। ऑर्डर आईडी के साथ संचालक से संपर्क करें।',test:'यह केवल परीक्षण है। बुकिंग नहीं हुई।',refunded:'संचालक ने रिफंड दर्ज किया है। बैंक से जाँचें।'},
 title:'स्वचालित भुगतान',text:'Paytm से 5% अग्रिम लें। मैन्युअल UPI भी उपलब्ध रहेगा।',off:'बंद',setup:'स्वीकृत Paytm गेटवे खाते को जोड़ने के लिए एडमिन से संपर्क करें। मर्चेंट कुंजी गुप्त रखें।',copyId:'मालिक की आईडी कॉपी करें',disable:'Paytm बंद करें',enable:'Paytm चालू करें',orders:'हाल के ऑर्डर',empty:'अभी कोई ऑर्डर नहीं है।',check:'Paytm से जाँचें',refundNote:'पहले Paytm में रिफंड पूरा करें। यहाँ केवल उसका विवरण दर्ज होगा।',refundRef:'रिफंड नंबर',refundCheck:'मैंने Paytm में रिफंड की पुष्टि कर ली है',record:'रिफंड दर्ज करें',close:'रद्द करें',verified:'भुगतान सत्यापित',loading:'भुगतान लोड हो रहे हैं…',deskError:'खाते की स्वीकृति, मर्चेंट सेटअप और माइग्रेशन 015 जाँचें।'}
}
