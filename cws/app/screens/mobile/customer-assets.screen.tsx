import React, { useEffect, useMemo, useState } from 'react';
import {
  PermissionsAndroid,

  Platform,
  ScrollView,
  StyleSheet,


} from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import { ThemedText as Text, ThemedView as View, ThemedTouchableOpacity as TouchableOpacity } from '../../components/mobile/themed';
import {
  launchCamera,
  launchImageLibrary,
  type Asset,
} from 'react-native-image-picker';
import {
  createImageUploadFormData,
  describeImageAsset,
  getImageUploadDescriptor,
  photoPickerOptions,
} from '../../utils/mobile-image';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import RemoteImage from '../../components/mobile/RemoteImage';
import {
  ActionButton,
  Card,
  colors,
  DetailsSheet,
  FilterBottomSheet,
  InfoMessage,
  LoadingSkeleton,
  ListItemTouchableOpacity,
  Page,
  SearchFilterBar,
  SegmentedTabs,
  showGlobalAlert,
  TextField,
  UploadActionButton,
} from '../../components/mobile/ui';
import {
  CarPayload,
  FlatPayload,
  SocietyPayload,
  useCreateCustomerCarMutation,
  useCreateCustomerFlatMutation,
  useCreateCustomerSocietyMutation,
  useDeleteCustomerCarMutation,
  useDeleteCustomerFlatMutation,
  useGetCustomerProfileQuery,
  useGetMyCarsQuery,
  useGetMyCarQrQuery,
  useGetMyFlatsQuery,
  useGetMySocietiesQuery,
  useUploadImageMutation,
  useUpdateCustomerCarMutation,
  useUpdateCustomerFlatMutation,
} from '../../store/customer.api';
import {useLoadingPress} from '../../components/mobile/use-loading-press';
import MotionAwareActivityIndicator from '../../components/mobile/motion-aware-activity-indicator';
import { Car, Flat, RelatedEntity, Society } from '../../store/types';
import { useAppSelector } from '../../store/hooks';
import { StackScreenProps } from '@react-navigation/stack';
import { NavigatorParamList } from '../../navigators/navigation-route';
import { BottomSheet } from '../../components/bottomSheet/BottomSheet';
import {useGetMyCompanyFeaturesQuery} from '../../store/company.api';

type Section = 'society' | 'flat' | 'car';
type AssetRouteName = 'CustomerSociety' | 'CustomerFlat' | 'CustomerCar';
type Props = StackScreenProps<NavigatorParamList, AssetRouteName>;
type AssetListItem =
  | { type: 'society'; value: Society }
  | { type: 'flat'; value: Flat }
  | { type: 'car'; value: Car };
const carTypeIcons: Record<Car['carType'], string> = {
  Hatchback: 'car-hatchback',
  Sedan: 'car-side',
  SUV: 'van-passenger',
  MUV: 'van-passenger',
  Luxury: 'car-sports',
  Other: 'car',
};
const verificationOptions = [
  { label: 'All verification statuses', value: 'All' },
  { label: 'Pending', value: 'PENDING' },
  { label: 'Verified', value: 'VERIFIED' },
  { label: 'Rejected', value: 'REJECTED' },
];
const carStatusOptions = [
  { label: 'All vehicle statuses', value: 'All' },
  { label: 'Active', value: 'Active' },
  { label: 'Inactive', value: 'Inactive' },
  { label: 'Maintenance', value: 'Maintenance' },
];

const errorText = (error: unknown) => {
  const value = error as { data?: { message?: string }; message?: string };
  return (
    value.data?.message || value.message || 'Request could not be completed.'
  );
};

const idOf = (entity: RelatedEntity | undefined) =>
  typeof entity === 'string' ? entity : entity?._id ?? '';

const societyDefaults: SocietyPayload = {
  name: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  contactPerson: '',
  phone: '',
  email: '',
  description: '',
  latitude: null,
  longitude: null,
};

const flatDefaults: FlatPayload = {
  societyId: '',
  flatNumber: '',
  block: '',
  floorNumber: undefined,
  flatType: '2BHK',
  area: undefined,
  status: 'Available',
  description: '',
};

const carDefaults: Omit<CarPayload, 'ownerName' | 'ownerPhone' | 'ownerEmail'> =
  {
    societyId: '',
    flatId: '',
    registrationNumber: '',
    make: '',
    model: '',
    color: '',
    imageUrl: '',
    carType: 'Sedan',
    parkingSlot: '',
    status: 'Active',
    description: '',
  };

const CustomerAssetsScreen = ({ route }: Props) => {
  const routeSection: Section =
    route.name === 'CustomerSociety'
      ? 'society'
      : route.name === 'CustomerFlat'
      ? 'flat'
      : 'car';
  const [section, setSection] = useState<Section>(routeSection);
  const [formVisible, setFormVisible] = useState(false);
  const [selectedSociety, setSelectedSociety] = useState<Society | null>(null);
  const [selectedFlat, setSelectedFlat] = useState<Flat | null>(null);
  const [selectedCar, setSelectedCar] = useState<Car | null>(null);
  const [carQrId, setCarQrId] = useState('');
  const companyFeaturesQuery = useGetMyCompanyFeaturesQuery();
  const canShowCarQr =
    companyFeaturesQuery.data?.data?.features?.customerCarQr !== false &&
    companyFeaturesQuery.data?.data?.features?.workerCarScan !== false;
  const [societyForm, setSocietyForm] = useState(societyDefaults);
  const [flatForm, setFlatForm] = useState(flatDefaults);
  const [carForm, setCarForm] = useState(carDefaults);
  const [pickedCarImage, setPickedCarImage] = useState<Asset | null>(null);
  const [carImagePreview, setCarImagePreview] = useState('');
  const [imageUploading, setImageUploading] = useState(false);
  const [editingFlat, setEditingFlat] = useState<string | null>(null);
  const [editingCar, setEditingCar] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [verificationFilter, setVerificationFilter] = useState('All');
  const [assetStatusFilter, setAssetStatusFilter] = useState('All');
  const [draftVerificationFilter, setDraftVerificationFilter] = useState('All');
  const [draftAssetStatusFilter, setDraftAssetStatusFilter] = useState('All');
  const [filterVisible, setFilterVisible] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [societies, setSocieties] = useState<Society[]>([]);
  const [flats, setFlats] = useState<Flat[]>([]);
  const [cars, setCars] = useState<Car[]>([]);

  const currentUser = useAppSelector(state => state.auth.user);
  const societyQuery = useGetMySocietiesQuery({ page, limit: 20 });
  const flatQuery = useGetMyFlatsQuery(
    { page, limit: 20 },
    {
    skip: section === 'society',
    },
  );
  const carQuery = useGetMyCarsQuery(
    { page, limit: 20 },
    { skip: section !== 'car' },
  );
  const carQrQuery = useGetMyCarQrQuery(
    selectedCar?._id ?? carQrId,
    {
      skip:
        !canShowCarQr ||
        !(selectedCar?._id || carQrId),
    },
  );
  const carQr = carQrQuery.data?.data;
  const profileQuery = useGetCustomerProfileQuery(undefined, {
    skip: section !== 'car',
  });
  useEffect(() => {
    setPage(1);
  }, [section]);

  useEffect(() => {
    setSection(routeSection);
  }, [route.name, routeSection]);

  useEffect(() => {
    const next = societyQuery.data?.data ?? [];
    setSocieties(previous =>
      page === 1
        ? next
        : [...previous, ...next.filter(item => !previous.some(existing => existing._id === item._id))],
    );
  }, [page, societyQuery.data?.data]);

  useEffect(() => {
    const next = flatQuery.data?.data ?? [];
    setFlats(previous =>
      page === 1
        ? next
        : [...previous, ...next.filter(item => !previous.some(existing => existing._id === item._id))],
    );
  }, [page, flatQuery.data?.data]);

  useEffect(() => {
    const next = carQuery.data?.data ?? [];
    setCars(previous =>
      page === 1
        ? next
        : [...previous, ...next.filter(item => !previous.some(existing => existing._id === item._id))],
    );
  }, [page, carQuery.data?.data]);
  const approvedSocieties = societies.filter(
    item => item.status === 'VERIFIED',
  );
  const verifiedFlats = flats.filter(
    item => item.verificationStatus === 'VERIFIED',
  );
  const owner = profileQuery.data?.data ?? currentUser;

  const [createSociety, societyMutation] = useCreateCustomerSocietyMutation();
  const [createFlat, flatMutation] = useCreateCustomerFlatMutation();
  const [updateFlat, flatUpdateMutation] = useUpdateCustomerFlatMutation();
  const [deleteFlat, flatDeleteMutation] = useDeleteCustomerFlatMutation();
  const [createCar, carMutation] = useCreateCustomerCarMutation();
  const [updateCar, carUpdateMutation] = useUpdateCustomerCarMutation();
  const [deleteCar, carDeleteMutation] = useDeleteCustomerCarMutation();
  const [uploadImage] = useUploadImageMutation();
  const isLoading =
    societyQuery.isLoading ||
    (section !== 'society' && flatQuery.isLoading) ||
    (section === 'car' && (carQuery.isLoading || profileQuery.isLoading));

  const clearFieldError = (field: string) =>
    setFieldErrors(previous => ({...previous, [field]: ''}));

  const useCurrentSocietyLocation = () => {
    if (Platform.OS === 'android') {
      PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      ).then(granted => {
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          setError('Location permission is required to use your current location.');
          return;
        }
        Geolocation.getCurrentPosition(
          position => {
            setSocietyForm(previous => ({
              ...previous,
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            }));
            setError('');
          },
          () => setError('Could not read your current location. Enter latitude and longitude manually.'),
          {enableHighAccuracy: true, timeout: 15000, maximumAge: 10000},
        );
      });
      return;
    }
    Geolocation.getCurrentPosition(
      position => {
        setSocietyForm(previous => ({
          ...previous,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }));
        setError('');
      },
      () => setError('Could not read your current location. Enter latitude and longitude manually.'),
      {enableHighAccuracy: true, timeout: 15000, maximumAge: 10000},
    );
  };

  const resetFormState = () => {
    setSocietyForm(societyDefaults);
    setFlatForm(flatDefaults);
    setCarForm(carDefaults);
    setPickedCarImage(null);
    setCarImagePreview('');
    setEditingFlat(null);
    setEditingCar(null);
    setFieldErrors({});
    setError('');
  };

  const submitSociety = async () => {
    console.log('Submitting society:', societyForm);
    setError('');
    setNotice('');
    const errors = {
      name: societyForm.name.trim() ? '' : 'Enter a society name.',
      address: societyForm.address.trim() ? '' : 'Enter the society address.',
      city: societyForm.city.trim() ? '' : 'Enter the city.',
      latitude:
        societyForm.latitude == null ||
        societyForm.longitude == null
          ? 'Select current location or enter latitude and longitude.'
          : '',
      longitude:
        societyForm.latitude == null ||
        societyForm.longitude == null
          ? 'Latitude and longitude must be entered together.'
          : '',
    };
    setFieldErrors(errors);
    if (Object.values(errors).some(Boolean)) {
      return;
    }
    try {
      console.log('Creating society ........',)
      await createSociety({
        ...societyForm,
        name: societyForm.name.trim(),
        address: societyForm.address.trim(),
        city: societyForm.city.trim(),
      }).unwrap();
      console.log('Society created successfully////////');
      setSocietyForm(societyDefaults);
      setNotice(
        'Society submitted. It will be available after admin verification.',
      );
      setFormVisible(false);
    } catch (requestError) {
      console.error('Error submitting society:', requestError);
      setError(errorText(requestError));
    }
  };

  const submitFlat = async () => {
    setError('');
    setNotice('');
    const errors = {
      societyId: flatForm.societyId ? '' : 'Choose a verified society.',
      flatNumber: flatForm.flatNumber.trim() ? '' : 'Enter the flat number.',
    };
    setFieldErrors(errors);
    if (Object.values(errors).some(Boolean)) {
      return;
    }
    const body = {
      ...flatForm,
      flatNumber: flatForm.flatNumber.trim(),
      flatType: flatForm.flatType.trim() || '2BHK',
      floorNumber:
        flatForm.floorNumber === undefined
          ? undefined
          : Number(flatForm.floorNumber),
      area: flatForm.area === undefined ? undefined : Number(flatForm.area),
    };
    try {
      if (editingFlat) {
        await updateFlat({ id: editingFlat, body }).unwrap();
        setNotice('Flat details updated.');
      } else {
        await createFlat(body).unwrap();
        setNotice(
          'Flat submitted. It will be available after admin verification.',
        );
      }
      setFlatForm(flatDefaults);
      setEditingFlat(null);
      setFormVisible(false);
    } catch (requestError) {
      setError(errorText(requestError));
    }
  };

  const submitCar = async () => {
    setError('');
    setNotice('');
    const errors = {
      societyId: carForm.societyId ? '' : 'Choose a verified society.',
      flatId: carForm.flatId ? '' : 'Choose a verified flat.',
      registrationNumber: carForm.registrationNumber.trim()
        ? ''
        : 'Enter the registration number.',
      model: carForm.model.trim() ? '' : 'Enter the car model.',
      color: carForm.color.trim() ? '' : 'Enter the car color.',
    };
    setFieldErrors(errors);
    if (Object.values(errors).some(Boolean)) {
      return;
    }
    try {
      let imageUrl = carForm.imageUrl || '';
      if (pickedCarImage) {
        const formData = createImageUploadFormData(pickedCarImage);
        setImageUploading(true);
        const uploadedImage = await uploadImage(formData).unwrap();
        imageUrl = uploadedImage.data.url;
        setCarForm(previous => ({ ...previous, imageUrl }));
        setCarImagePreview(imageUrl);
        setPickedCarImage(null);
      }
      const body = {
        ...carForm,
        imageUrl,
        ownerName: owner?.name || '',
        ownerPhone: owner?.phone || '',
        ownerEmail: owner?.email || '',
        registrationNumber: carForm.registrationNumber.trim().toUpperCase(),
        model: carForm.model.trim(),
        color: carForm.color.trim(),
      };
      if (!body.ownerName || !body.ownerPhone) {
        setError(
          'Your profile must include a name and phone number to register a car.',
        );
        return;
      }
      if (editingCar) {
        await updateCar({ id: editingCar, body }).unwrap();
        setNotice('Car details updated.');
      } else {
        await createCar(body).unwrap();
        setNotice(
          'Car submitted. It will be available for booking after admin verification.',
        );
      }
      setCarForm(carDefaults);
      setPickedCarImage(null);
      setCarImagePreview('');
      setEditingCar(null);
      setFormVisible(false);
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setImageUploading(false);
    }
  };

  const pickCarImage = async (source: 'camera' | 'library') => {
    setError('');
    try {
      if (source === 'camera' && Platform.OS === 'android') {
        const permission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.CAMERA,
        );
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          setError('Camera permission is required to take a car photo.');
          return;
        }
      }
      const options = photoPickerOptions(0.7, 1280, false);
      const result =
        source === 'camera'
          ? await launchCamera({
              ...options,
              cameraType: 'back',
              saveToPhotos: false,
            })
          : await launchImageLibrary(options);
      if (result.didCancel) return;
      if (result.errorCode || result.errorMessage) {
        setError(
          `Photo picker error (${result.errorCode || 'unknown'}): ${
            result.errorMessage || 'No additional details were returned.'
          }`,
        );
        return;
      }
      const asset = result.assets?.[0];
      if (!asset) {
        setError(describeImageAsset());
        return;
      }
      const descriptor = getImageUploadDescriptor(asset);
      setPickedCarImage(asset);
      setCarImagePreview(descriptor.uri);
    } catch (pickerError) {
      setError(errorText(pickerError));
    }
  };

  const chooseCarImage = () => {
    showGlobalAlert('Car photo', 'Take a photo or choose one from your gallery.', [
      {
        text: 'Take photo',
        onPress: () => {
          pickCarImage('camera');
        },
      },
      {
        text: 'Choose from gallery',
        onPress: () => {
          pickCarImage('library');
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const removeFlat = async (flat: Flat) => {
    setError('');
    setNotice('');
    try {
      await deleteFlat(flat._id).unwrap();
      setNotice(`Flat ${flat.flatNumber} removed.`);
    } catch (requestError) {
      setError(errorText(requestError));
    }
  };

  const removeCar = async (car: Car) => {
    setError('');
    setNotice('');
    try {
      await deleteCar(car._id).unwrap();
      setNotice(`${car.registrationNumber} removed.`);
    } catch (requestError) {
      setError(errorText(requestError));
    }
  };

  const startFlatEdit = (flat: Flat) => {
    setSelectedFlat(null);
    setFormVisible(true);
    setEditingFlat(flat._id);
    setFlatForm({
      societyId: idOf(flat.societyId),
      flatNumber: flat.flatNumber,
      block: flat.block ?? '',
      floorNumber: flat.floorNumber,
      flatType: flat.flatType ?? '',
      area: flat.area,
      status: flat.status,
      description: flat.description ?? '',
    });
    setNotice('');
    setError('');
    setFieldErrors({});
  };

  const startCarEdit = (car: Car) => {
    setSelectedCar(null);
    setFormVisible(true);
    setEditingCar(car._id);
    setCarForm({
      societyId: idOf(car.societyId),
      flatId: idOf(car.flatId),
      registrationNumber: car.registrationNumber,
      make: car.make,
      model: car.model,
      color: car.color,
      carType: car.carType,
      parkingSlot: car.parkingSlot ?? '',
      status: car.status as CarPayload['status'],
      description: car.description ?? '',
      imageUrl: car.imageUrl ?? '',
    });
    setPickedCarImage(null);
    setCarImagePreview(car.imageUrl ?? '');
    setNotice('');
    setError('');
    setFieldErrors({});
  };

  const openCreateForm = () => {
    setError('');
    setNotice('');
    setEditingFlat(null);
    setEditingCar(null);
    setSocietyForm(societyDefaults);
    setFlatForm(flatDefaults);
    setCarForm(carDefaults);
    setPickedCarImage(null);
    setCarImagePreview('');
    setFieldErrors({});
    setFormVisible(true);
  };
  const assetList = useMemo<AssetListItem[]>(() => {
    if (section === 'society') {
      return societies.map(value => ({ type: 'society', value }));
    }
    if (section === 'flat') {
      return flats.map(value => ({ type: 'flat', value }));
    }
    return cars.map(value => ({ type: 'car', value }));
  }, [cars, flats, section, societies]);
  const visibleAssetList = useMemo(() => {
    const term = search.trim().toLowerCase();
    return assetList.filter(item => {
      if (item.type === 'society') {
        const matchesStatus =
          verificationFilter === 'All' ||
          item.value.status === verificationFilter;
        if (!matchesStatus) return false;
        if (!term) return true;
        return [
          item.value.name,
          item.value.address,
          item.value.city,
          item.value.state,
          item.value.pincode,
          item.value.status,
          item.value.contactPerson,
          item.value.phone,
          item.value.email,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(term);
      }
      if (
        verificationFilter !== 'All' &&
        item.value.verificationStatus !== verificationFilter
      ) {
        return false;
      }
      if (
        item.type === 'car' &&
        assetStatusFilter !== 'All' &&
        item.value.status !== assetStatusFilter
      ) {
        return false;
      }
      if (!term) return true;
      const searchableText =
        item.type === 'flat'
          ? [
              item.value.flatNumber,
              item.value.block,
              item.value.floorNumber,
              item.value.verificationStatus,
              label(item.value.societyId),
            ]
          : [
              item.value.registrationNumber,
              item.value.make,
              item.value.model,
              item.value.color,
              item.value.carType,
              item.value.parkingSlot,
              item.value.status,
              item.value.verificationStatus,
              label(item.value.societyId),
              label(item.value.flatId),
            ];
      return searchableText
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [assetList, assetStatusFilter, search, verificationFilter]);
  const verificationLabel =
    verificationOptions.find(option => option.value === verificationFilter)
      ?.label ?? verificationFilter;
  const assetStatusOptions =
    carStatusOptions;
  const assetStatusLabel =
    assetStatusOptions.find(option => option.value === assetStatusFilter)
      ?.label ?? assetStatusFilter;
  const headingTitle =
    section === 'society'
      ? 'Registered societies'
      : section === 'flat'
      ? 'Registered flats'
      : 'Registered cars';
  const emptyTitle =
    section === 'society'
      ? 'No society registered'
      : section === 'flat'
      ? 'No flats registered'
      : 'No cars registered';
  const emptyDescription =
    section === 'society'
      ? 'Add your society first. Once verified, you can register flats and cars.'
      : section === 'flat'
      ? 'Register a flat in one of your verified societies to continue.'
      : 'Add your car details to make it available for wash bookings.';
  const hasLoadError =
    societyQuery.isError ||
    (section !== 'society' && flatQuery.isError) ||
    (section === 'car' && (carQuery.isError || profileQuery.isError));

  return (
    <Page
      listData={isLoading || hasLoadError ? [] : visibleAssetList}
      isLoading={isLoading}
      isFetching={societyQuery.isFetching || flatQuery.isFetching || carQuery.isFetching}
      onEndReached={() => {
        const activeQuery =
          section === 'society'
            ? societyQuery
            : section === 'flat'
            ? flatQuery
            : carQuery;
        const activeMeta = activeQuery.data?.meta;
        const totalPages = activeMeta?.totalPage ?? 1;
        if (!activeQuery.isFetching && page < totalPages) {
          setPage(current => current + 1);
        }
      }}
      isError={hasLoadError}
      errorMessage="Could not load these records. Pull down to retry."
      emptyTitle={
        assetList.length ? 'No matching records' : emptyTitle
      }
      emptyMessage={
        assetList.length
          ? 'Try another search or reset the filters.'
          : emptyDescription
      }
      emptyAction={
        assetList.length ? (
          <ActionButton
            title="Clear filters"
            onPress={() => {
              setSearch('');
              setVerificationFilter('All');
              setAssetStatusFilter('All');
            }}
          />
        ) : (
          <ActionButton
            title={`Add ${section}`}
            onPress={() => setFormVisible(true)}
          />
        )
      }
      listKeyExtractor={item => item.value._id}
      renderListItem={({ item, index }) => {
        if (item.type === 'society') {
          return (
            <SocietyCard
              society={item.value}
              entranceIndex={index}
              onPress={() => setSelectedSociety(item.value)}
            />
          );
        }
        if (item.type === 'flat') {
          const hasVerifiedCar =
            cars.some(
              car =>
                car.verificationStatus === 'VERIFIED' &&
                idOf(car.flatId) === item.value._id,
            );
          return (
            <FlatCard
              flat={item.value}
              entranceIndex={index}
              onPress={() => setSelectedFlat(item.value)}
              onEdit={() => startFlatEdit(item.value)}
              onDelete={() => removeFlat(item.value)}
              busy={flatDeleteMutation.isLoading}
              canManage={!hasVerifiedCar}
            />
          );
        }
        const canManageCar = item.value.verificationStatus !== 'VERIFIED';
        return (
          <CarCard
            car={item.value}
            entranceIndex={index}
            onPress={() => setSelectedCar(item.value)}
            onEdit={() => startCarEdit(item.value)}
            onDelete={() => removeCar(item.value)}
            busy={carDeleteMutation.isLoading}
            canManage={canManageCar}
          />
        );
      }}
      headerAction={
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Add ${section}`}
          onPress={openCreateForm}
          style={styles.addButton}
        >
          <Feather name="plus" size={21} color={colors.white} />
        </TouchableOpacity>
      }
    >
      <SegmentedTabs
        active={section}
        tabs={[
          {value: 'society', label: 'Society', icon: 'home'},
          {value: 'flat', label: 'Flat', icon: 'grid'},
          {value: 'car', label: 'Car', icon: 'truck'},
        ]}
        onChange={value => {
          const nextSection = value as Section;
          if (nextSection === section) return;
          setSection(nextSection);
          setPage(1);
          setSearch('');
          setVerificationFilter('All');
          setAssetStatusFilter('All');
          setSelectedSociety(null);
          setSelectedFlat(null);
          setSelectedCar(null);
          setFormVisible(false);
          resetFormState();
        }}
      />
      {isLoading ? <LoadingSkeleton rows={3} /> : null}
      {societyQuery.isError ||
      (section !== 'society' && flatQuery.isError) ||
      (section === 'car' && (carQuery.isError || profileQuery.isError)) ? (
        <View style={styles.list}>
          <InfoMessage
            text="Some registration data could not be loaded. Please retry."
            variant="error"
          />
          <ActionButton
            title="Retry loading"
            variant="secondary"
            onPress={() => {
              societyQuery.refetch();
              if (section !== 'society') flatQuery.refetch();
              if (section === 'car') {
                carQuery.refetch();
                profileQuery.refetch();
              }
            }}
          />
        </View>
      ) : null}
      {!formVisible && error ? (
        <InfoMessage text={error} variant="error" />
      ) : null}
      {!formVisible && notice ? (
        <InfoMessage text={notice} variant="success" />
      ) : null}
      <ListHeading title={headingTitle} count={visibleAssetList.length} />
      <SearchFilterBar
        value={search}
        onChangeText={setSearch}
        placeholder={
          section === 'society'
            ? 'Search societies'
            : section === 'flat'
            ? 'Search flats'
            : 'Search cars'
        }
        filterAccessibilityLabel={`Filter ${section} records`}
        hasActiveFilters={
          verificationFilter !== 'All' ||
          (section === 'car' && assetStatusFilter !== 'All')
        }
        onFilterPress={() => {
          setDraftVerificationFilter(verificationFilter);
          setDraftAssetStatusFilter(assetStatusFilter);
          setFilterVisible(true);
        }}
      />
      <View style={styles.activeFilters}>
        <Text style={styles.activeFilterLabel}>Showing</Text>
        <View style={styles.activeFilterChip}>
          <Text style={styles.activeFilterText}>
            {section === 'society'
              ? verificationLabel
              : verificationFilter === 'All' &&
                  (section !== 'car' || assetStatusFilter === 'All')
              ? 'All statuses'
              : [
                  verificationFilter !== 'All' ? verificationLabel : null,
                  section === 'car' && assetStatusFilter !== 'All'
                    ? assetStatusLabel
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
          </Text>
        </View>
      </View>
      <FilterBottomSheet
        visible={filterVisible}
        setVisible={setFilterVisible}
        title={`Filter ${section} records`}
        subtitle="Choose which registration statuses to show"
        groups={[
          {
            key: 'verification',
            title:
              section === 'society' ? 'Approval status' : 'Verification status',
            value: draftVerificationFilter,
            defaultValue: 'All',
            options: verificationOptions,
            onChange: setDraftVerificationFilter,
          },
          ...(section !== 'car'
            ? []
            : [
                {
                  key: 'assetStatus',
                  title: 'Vehicle status',
                  value: draftAssetStatusFilter,
                  defaultValue: 'All',
                  options: assetStatusOptions,
                  onChange: setDraftAssetStatusFilter,
                },
              ]),
        ]}
        onApply={() => {
          setVerificationFilter(draftVerificationFilter);
          setAssetStatusFilter(
            section === 'car' ? draftAssetStatusFilter : 'All',
          );
        }}
        onReset={() => {
          setVerificationFilter('All');
          setAssetStatusFilter('All');
        }}
      />
      {section === 'society' ? (
        <>
          <FormSheet
            visible={formVisible}
            title="Register a society"
            subtitle="Add community and contact information for verification."
            icon="home"
            onClose={() => setFormVisible(false)}
            onDismiss={resetFormState}
          >
            {error ? <InfoMessage text={error} variant="error" /> : null}
            <Card style={styles.formSection}>
              <FormSectionHeader
                icon="home"
                title="Community details"
                subtitle="Basic location information"
              />
              <TextField
                placeholder="Society name *"
                value={societyForm.name}
                onChangeText={name => {
                  setSocietyForm({ ...societyForm, name });
                  clearFieldError('name');
                }}
                invalid={Boolean(fieldErrors.name)}
                error={fieldErrors.name}
              />
              <TextField
                placeholder="Address *"
                value={societyForm.address}
                onChangeText={address => {
                  setSocietyForm({ ...societyForm, address });
                  clearFieldError('address');
                }}
                invalid={Boolean(fieldErrors.address)}
                error={fieldErrors.address}
              />
              <TextField
                placeholder="City *"
                value={societyForm.city}
                onChangeText={city => {
                  setSocietyForm({ ...societyForm, city });
                  clearFieldError('city');
                }}
                invalid={Boolean(fieldErrors.city)}
                error={fieldErrors.city}
              />
              <TextField
                placeholder="State"
                value={societyForm.state}
                onChangeText={state =>
                  setSocietyForm({ ...societyForm, state })
                }
              />
              <TextField
                placeholder="Pincode"
                value={societyForm.pincode}
                onChangeText={pincode =>
                  setSocietyForm({ ...societyForm, pincode })
                }
                keyboardType="number-pad"
              />
              <ActionButton
                title="Use my current location"
                onPress={useCurrentSocietyLocation}
              />
              <TextField
                placeholder="Latitude"
                value={
                  societyForm.latitude == null
                    ? ''
                    : String(societyForm.latitude)
                }
                onChangeText={latitude => {
                  const value = latitude.trim();
                  setSocietyForm(previous => ({
                    ...previous,
                    latitude: value === '' ? null : Number(value),
                  }));
                  clearFieldError('latitude');
                }}
                keyboardType="decimal-pad"
                invalid={Boolean(fieldErrors.latitude)}
                error={fieldErrors.latitude}
              />
              <TextField
                placeholder="Longitude"
                value={
                  societyForm.longitude == null
                    ? ''
                    : String(societyForm.longitude)
                }
                onChangeText={longitude => {
                  const value = longitude.trim();
                  setSocietyForm(previous => ({
                    ...previous,
                    longitude: value === '' ? null : Number(value),
                  }));
                  clearFieldError('longitude');
                }}
                keyboardType="decimal-pad"
                invalid={Boolean(fieldErrors.longitude)}
                error={fieldErrors.longitude}
              />
            </Card>
            <Card style={styles.formSection}>
              <FormSectionHeader
                icon="phone"
                title="Contact details"
                subtitle="Optional point of contact for verification"
              />
              <TextField
                placeholder="Contact person"
                value={societyForm.contactPerson}
                onChangeText={contactPerson =>
                  setSocietyForm({ ...societyForm, contactPerson })
                }
              />
              <TextField
                placeholder="Contact phone"
                value={societyForm.phone}
                onChangeText={phone =>
                  setSocietyForm({ ...societyForm, phone })
                }
                keyboardType="phone-pad"
              />
              <TextField
                placeholder="Contact email"
                value={societyForm.email}
                onChangeText={email =>
                  setSocietyForm({ ...societyForm, email })
                }
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </Card>
            <ActionButton
              title={
                societyMutation.isLoading ? 'Submitting...' : 'Submit society'
              }
              onPress={submitSociety}
              disabled={societyMutation.isLoading}
            />
          </FormSheet>
        </>
      ) : null}

      {section === 'flat' ? (
        <>
          <FormSheet
            visible={formVisible}
            title={editingFlat ? 'Edit flat' : 'Register a flat'}
            subtitle="Connect the flat to a verified society and add its details."
            icon="grid"
            onClose={() => setFormVisible(false)}
            onDismiss={resetFormState}
          >
            {error ? <InfoMessage text={error} variant="error" /> : null}
            <Card style={styles.formSection}>
              <FormSectionHeader
                icon="home"
                title="Society"
                subtitle="Choose the community where the flat is located"
              />
              {approvedSocieties.length ? (
                <ChoiceList
                  title="Choose a verified society"
                  items={approvedSocieties.map(item => ({
                    id: item._id,
                    label: item.name,
                  }))}
                  selected={flatForm.societyId}
                  onSelect={societyId => {
                    setFlatForm({ ...flatForm, societyId });
                    clearFieldError('societyId');
                  }}
                />
              ) : (
                <InfoMessage text="A society submitted by you must be verified by admin before you can register its flat." />
              )}
              {fieldErrors.societyId ? (
                <InfoMessage text={fieldErrors.societyId} variant="error" />
              ) : null}
            </Card>
            <Card style={styles.formSection}>
              <FormSectionHeader
                icon="grid"
                title="Flat details"
                subtitle="Enter the flat number and property information"
              />
              <TextField
                placeholder="Flat number *"
                value={flatForm.flatNumber}
                onChangeText={flatNumber => {
                  setFlatForm({ ...flatForm, flatNumber });
                  clearFieldError('flatNumber');
                }}
                invalid={Boolean(fieldErrors.flatNumber)}
                error={fieldErrors.flatNumber}
              />
              <TextField
                placeholder="Block"
                value={flatForm.block}
                onChangeText={block => setFlatForm({ ...flatForm, block })}
              />
              <TextField
                placeholder="Floor number"
                value={flatForm.floorNumber?.toString() ?? ''}
                onChangeText={value =>
                  setFlatForm({
                    ...flatForm,
                    floorNumber: value ? Number(value) : undefined,
                  })
                }
                keyboardType="number-pad"
              />
            </Card>
            <ActionButton
              title={
                flatMutation.isLoading || flatUpdateMutation.isLoading
                  ? 'Saving...'
                  : editingFlat
                  ? 'Save flat'
                  : 'Submit flat'
              }
              onPress={submitFlat}
              disabled={
                !approvedSocieties.length ||
                flatMutation.isLoading ||
                flatUpdateMutation.isLoading
              }
            />
            {editingFlat ? (
              <ActionButton
                title="Cancel edit"
                variant="secondary"
                onPress={() => {
                  setEditingFlat(null);
                  setFlatForm(flatDefaults);
                  setFormVisible(false);
                }}
              />
            ) : null}
          </FormSheet>
        </>
      ) : null}

      {section === 'car' ? (
        <>
          <FormSheet
            visible={formVisible}
            title={editingCar ? 'Edit car' : 'Register a car'}
            subtitle="Add vehicle details and link it to your registered flat."
            icon="truck"
            onClose={() => setFormVisible(false)}
            onDismiss={resetFormState}
          >
            {error ? <InfoMessage text={error} variant="error" /> : null}
            <Card style={styles.formSection}>
              <FormSectionHeader
                icon="map-pin"
                title="Parking location"
                subtitle="Select a verified society and flat"
              />
              {!approvedSocieties.length ? (
                <InfoMessage text="A verified society is required before registering a car." />
              ) : null}
              <ChoiceList
                title="Choose a verified society"
                items={approvedSocieties.map(item => ({
                  id: item._id,
                  label: item.name,
                }))}
                selected={carForm.societyId}
                onSelect={societyId => {
                  setCarForm({ ...carForm, societyId, flatId: '' });
                  clearFieldError('societyId');
                  clearFieldError('flatId');
                }}
              />
              {fieldErrors.societyId ? (
                <InfoMessage text={fieldErrors.societyId} variant="error" />
              ) : null}
              <ChoiceList
                title="Choose a verified flat"
                items={verifiedFlats
                  .filter(flat => idOf(flat.societyId) === carForm.societyId)
                  .map(flat => ({
                    id: flat._id,
                    label: `${flat.block ? `${flat.block} · ` : ''}${
                      flat.flatNumber
                    }`,
                  }))}
                selected={carForm.flatId}
                onSelect={flatId => {
                  setCarForm({ ...carForm, flatId });
                  clearFieldError('flatId');
                }}
              />
              {fieldErrors.flatId ? (
                <InfoMessage text={fieldErrors.flatId} variant="error" />
              ) : null}
            </Card>
            <Card style={styles.formSection}>
              <FormSectionHeader
                icon="truck"
                title="Vehicle details"
                subtitle="Owner contact details are taken from your profile"
              />
              <TextField
                placeholder="Registration number *"
                value={carForm.registrationNumber}
                onChangeText={registrationNumber => {
                  setCarForm({ ...carForm, registrationNumber });
                  clearFieldError('registrationNumber');
                }}
                autoCapitalize="characters"
                invalid={Boolean(fieldErrors.registrationNumber)}
                error={fieldErrors.registrationNumber}
              />
              <TextField
                placeholder="Model *"
                value={carForm.model}
                onChangeText={model => {
                  setCarForm({ ...carForm, model });
                  clearFieldError('model');
                }}
                invalid={Boolean(fieldErrors.model)}
                error={fieldErrors.model}
              />
              <TextField
                placeholder="Color *"
                value={carForm.color}
                onChangeText={color => {
                  setCarForm({ ...carForm, color });
                  clearFieldError('color');
                }}
                invalid={Boolean(fieldErrors.color)}
                error={fieldErrors.color}
              />
              <ChoiceList
                title="Car type"
                items={(
                  [
                    'Hatchback',
                    'Sedan',
                    'SUV',
                    'MUV',
                    'Luxury',
                    'Other',
                  ] as const
                ).map(type => ({
                  id: type,
                  label: type,
                  icon: carTypeIcons[type],
                }))}
                selected={carForm.carType}
                onSelect={carType =>
                  setCarForm({ ...carForm, carType: carType as Car['carType'] })
                }
              />
              <TextField
                placeholder="Parking slot (optional)"
                value={carForm.parkingSlot}
                onChangeText={parkingSlot =>
                  setCarForm({ ...carForm, parkingSlot })
                }
              />
            </Card>
            <Card style={styles.formSection}>
              <FormSectionHeader
                icon="image"
                title="Car photo"
                subtitle="Optional · JPEG, PNG, or WebP up to 5 MB"
              />
              {carImagePreview ? (
                <RemoteImage
                  source={{ uri: carImagePreview }}
                  style={styles.carImagePreview}
                  onError={event =>
                    setError(
                      `Car photo was selected, but its preview could not load: ${
                        event.nativeEvent.error ||
                        'Image source is unavailable.'
                      }`,
                    )
                  }
                />
              ) : null}
              <UploadActionButton
                title={
                  pickedCarImage
                    ? 'Choose a different image'
                    : carImagePreview
                    ? 'Change car image'
                    : 'Upload car image'
                }
                variant="secondary"
                onPress={chooseCarImage}
                disabled={
                  imageUploading ||
                  carMutation.isLoading ||
                  carUpdateMutation.isLoading
                }
              />
              {carImagePreview ? (
                <ActionButton
                  title="Remove car image"
                  variant="secondary"
                  onPress={() => {
                    setPickedCarImage(null);
                    setCarForm(previous => ({ ...previous, imageUrl: '' }));
                    setCarImagePreview('');
                  }}
                  disabled={
                    imageUploading ||
                    carMutation.isLoading ||
                    carUpdateMutation.isLoading
                  }
                />
              ) : null}
            </Card>
            <Card style={styles.formSection}>
              <FormSectionHeader
                icon="check-circle"
                title="Save registration"
                subtitle="Your car will be reviewed before it is available for booking"
              />
              <ActionButton
                title={
                  imageUploading
                    ? 'Uploading image...'
                    : carMutation.isLoading || carUpdateMutation.isLoading
                    ? 'Saving...'
                    : editingCar
                    ? 'Save car'
                    : 'Submit car'
                }
                onPress={submitCar}
                disabled={
                  !approvedSocieties.length ||
                  imageUploading ||
                  carMutation.isLoading ||
                  carUpdateMutation.isLoading
                }
              />
              {editingCar ? (
                <ActionButton
                  title="Cancel edit"
                  variant="secondary"
                  onPress={() => {
                    setEditingCar(null);
                    setCarForm(carDefaults);
                    setPickedCarImage(null);
                    setCarImagePreview('');
                    setFormVisible(false);
                  }}
                />
              ) : null}
            </Card>
          </FormSheet>
        </>
      ) : null}
      <DetailsSheet
        visible={Boolean(selectedSociety)}
        setVisible={visible => !visible && setSelectedSociety(null)}
        title={selectedSociety?.name || 'Society details'}
      >
        {selectedSociety ? (
          <>
            <Card style={styles.detailHero}>
              <View style={styles.assetDetailHeroHeader}>
                <View style={styles.detailHeroIcon}>
                  <Feather name="home" size={20} color={colors.primary} />
                </View>
                <View style={styles.assetTitleGroup}>
                  <Text style={styles.cardTitle}>{selectedSociety.name}</Text>
                  <Text style={styles.detail} numberOfLines={2}>
                    {selectedSociety.city}
                    {selectedSociety.state ? `, ${selectedSociety.state}` : ''}
                  </Text>
                </View>
                <Status value={selectedSociety.status} />
              </View>
              <View style={styles.detailHeroMeta}>
                <Feather name="map-pin" size={14} color={colors.primary} />
                <Text style={styles.detailHeroMeta}>
                  {selectedSociety.address}
                  {selectedSociety.pincode
                    ? ` · ${selectedSociety.pincode}`
                    : ''}
                </Text>
              </View>
            </Card>
            <AssetSection icon="map" title="Community location">
              <AssetDetail
                title="Address"
                value={[
                  selectedSociety.address,
                  selectedSociety.city,
                  selectedSociety.state,
                  selectedSociety.pincode,
                ]
                  .filter(Boolean)
                  .join(', ')}
              />
              <AssetDetail
                title="Description"
                value={selectedSociety.description}
              />
            </AssetSection>
            <AssetSection icon="phone" title="Contact & verification">
              <AssetDetail
                title="Contact person"
                value={selectedSociety.contactPerson}
              />
              <AssetDetail title="Phone" value={selectedSociety.phone} />
              <AssetDetail title="Email" value={selectedSociety.email} />
              <AssetDetail
                title="Admin note"
                value={selectedSociety.verificationNote}
              />
            </AssetSection>
          </>
        ) : null}
      </DetailsSheet>
      <DetailsSheet
        visible={Boolean(selectedFlat)}
        setVisible={visible => !visible && setSelectedFlat(null)}
        title={
          selectedFlat
            ? `${selectedFlat.block ? `${selectedFlat.block} · ` : ''}${
                selectedFlat.flatNumber
              }`
            : 'Flat details'
        }
      >
        {selectedFlat ? (
          <>
            <Card style={styles.detailHero}>
              <View style={styles.assetDetailHeroHeader}>
                <View style={styles.detailHeroIcon}>
                  <Feather name="grid" size={20} color={colors.primary} />
                </View>
                <View style={styles.assetTitleGroup}>
                  <Text style={styles.cardTitle}>
                    {selectedFlat.block ? `${selectedFlat.block} · ` : ''}
                    {selectedFlat.flatNumber}
                  </Text>
                  <Text style={styles.detail} numberOfLines={1}>
                    {label(selectedFlat.societyId)}
                  </Text>
                </View>
                <Status value={selectedFlat.verificationStatus} />
              </View>
              <View style={styles.assetTagRow}>
                {selectedFlat.floorNumber !== undefined ? (
                  <View style={styles.assetTag}>
                    <Text style={styles.assetTag}>
                      Floor {selectedFlat.floorNumber}
                    </Text>
                  </View>
                ) : null}
                {selectedFlat.area ? (
                  <View style={styles.assetTag}>
                    <Text style={styles.assetTag}>
                      {selectedFlat.area} sq. ft.
                    </Text>
                  </View>
                ) : null}
              </View>
            </Card>
            <AssetSection icon="grid" title="Flat information">
              <AssetDetail
                title="Society"
                value={label(selectedFlat.societyId)}
              />
              <AssetDetail
                title="Floor"
                value={selectedFlat.floorNumber?.toString()}
              />
              <AssetDetail
                title="Description"
                value={selectedFlat.description}
              />
            </AssetSection>
            <AssetSection icon="check-circle" title="Verification">
              <AssetDetail
                title="Verification status"
                value={selectedFlat.verificationStatus}
              />
              <AssetDetail
                title="Admin note"
                value={selectedFlat.verificationNote}
              />
            </AssetSection>
          </>
        ) : null}
      </DetailsSheet>
      <DetailsSheet
        visible={Boolean(selectedCar)}
        setVisible={visible => !visible && setSelectedCar(null)}
        title={selectedCar?.registrationNumber || 'Car details'}
      >
        {selectedCar ? (
          <>
            {canShowCarQr ? (
              selectedCar.verificationStatus === 'VERIFIED' ? (
                <Card style={styles.qrCodePanel}>
                  {carQrQuery.isLoading ? (
                    <Text style={styles.qrCopy}>Loading QR code...</Text>
                  ) : carQrQuery.isError ||
                    !carQr?.qrCodeImage ? (
                    <>
                      <InfoMessage
                        text="Could not load this car's QR code. Retry from the QR action below."
                        variant="error"
                      />
                    </>
                  ) : (
                    <>
                      <Text style={styles.cardTitle}>
                        {carQr.registrationNumber}
                      </Text>
                      <RemoteImage
                        source={{uri: carQr.qrCodeImage}}
                        style={styles.qrCodeImage}
                        resizeMode="contain"
                        accessibilityLabel={`Verification QR for ${carQr.registrationNumber}`}
                      />
                      <Text style={styles.qrCopy}>
                        Show this code to your assigned worker before the wash starts.
                      </Text>
                    </>
                  )}
                </Card>
              ) : (
                <InfoMessage
                  text="The QR code will be available after admin verification."
                />
              )
            ) : null}
            <Card style={styles.detailHero}>
              {selectedCar.imageUrl ? (
                <RemoteImage
                  source={{ uri: selectedCar.imageUrl }}
                  style={styles.carDetailImage}
                />
              ) : (
                <View style={styles.carDetailPlaceholder}>
                  <Feather name="truck" size={30} color={colors.primary} />
                </View>
              )}
              <View style={styles.assetDetailHeroHeader}>
                <View style={styles.assetTitleGroup}>
                  <Text style={styles.cardTitle}>
                    {selectedCar.registrationNumber}
                  </Text>
                  <Text style={styles.detail}>
                    {selectedCar.make} {selectedCar.model}
                  </Text>
                </View>
                <Status value={selectedCar.verificationStatus} />
              </View>
              <View style={styles.assetTagRow}>
                <Status value={selectedCar.status} />
                <View style={styles.assetTag}>
                  <Text style={styles.assetTag}>{selectedCar.carType}</Text>
                </View>
                <View style={styles.assetTag}>
                  <Text style={styles.assetTag}>{selectedCar.color}</Text>
                </View>
              </View>
            </Card>
            <AssetSection icon="truck" title="Vehicle information">
              <AssetDetail
                title="Make and model"
                value={`${selectedCar.make} ${selectedCar.model}`}
              />
              <AssetDetail title="Type" value={selectedCar.carType} />
              <AssetDetail title="Color" value={selectedCar.color} />
              <AssetDetail
                title="Parking slot"
                value={selectedCar.parkingSlot}
              />
              <AssetDetail title="Vehicle status" value={selectedCar.status} />
            </AssetSection>
            <AssetSection icon="map-pin" title="Parking location">
              <AssetDetail
                title="Society"
                value={label(selectedCar.societyId)}
              />
              <AssetDetail title="Flat" value={label(selectedCar.flatId)} />
            </AssetSection>
            <AssetSection icon="user" title="Owner & verification">
              <AssetDetail title="Owner" value={selectedCar.ownerName} />
              <AssetDetail title="Phone" value={selectedCar.ownerPhone} />
              <AssetDetail title="Email" value={selectedCar.ownerEmail} />
              <AssetDetail
                title="Description"
                value={selectedCar.description}
              />
              <AssetDetail
                title="Verification status"
                value={selectedCar.verificationStatus}
              />
              <AssetDetail
                title="Admin note"
                value={selectedCar.verificationNote}
              />
            </AssetSection>
            {canShowCarQr && selectedCar.verificationStatus === 'VERIFIED' ? (
              <View style={styles.assetActions}>
                <IconAction
                  icon="maximize"
                  label="Show car QR code"
                  onPress={() => {
                    setCarQrId(selectedCar._id);
                    setSelectedCar(null);
                  }}
                />
              </View>
            ) : null}
          </>
        ) : null}
      </DetailsSheet>
      <DetailsSheet
        visible={Boolean(carQrId) && !selectedCar}
        setVisible={visible => !visible && setCarQrId('')}
        title="Verified car QR code">
        {carQrQuery.isLoading ? (
          <Text style={styles.qrCopy}>Loading QR code...</Text>
        ) : carQrQuery.isError || !carQr?.qrCodeImage ? (
          <>
            <InfoMessage
              text="Could not load this car's QR code. Confirm the car is verified and retry."
              variant="error"
            />
            <View style={styles.assetActions}>
              <IconAction
                icon="refresh-cw"
                label="Retry QR code loading"
                onPress={() => carQrQuery.refetch()}
              />
            </View>
          </>
        ) : (
          <View style={styles.qrCodePanel}>
            <Text style={styles.cardTitle}>
              {carQr.registrationNumber}
            </Text>
            <RemoteImage
              source={{uri: carQr.qrCodeImage}}
              style={styles.qrCodeImage}
              resizeMode="contain"
              accessibilityLabel={`Verification QR for ${carQr.registrationNumber}`}
            />
            <Text style={styles.qrCopy}>
              Show this code to your assigned worker before the wash starts.
            </Text>
          </View>
        )}
      </DetailsSheet>
    </Page>
  );
};

const ChoiceList = ({
  title,
  items,
  selected,
  onSelect,
}: {
  title: string;
  items: {
    id: string;
    label: string;
    icon?: string;
  }[];
  selected: string;
  onSelect: (id: string) => void;
}) => (
  <View style={styles.choiceGroup}>
    <Text style={styles.fieldLabel}>{title}</Text>
    {items.length ? (
      <View style={styles.choices}>
        {items.map(item => (
          <TouchableOpacity
            key={item.id}
            onPress={() => onSelect(item.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: selected === item.id }}
            style={[
              styles.choice,
              selected === item.id && styles.choiceSelected,
            ]}
          >
            {item.icon ? (
              <MaterialCommunityIcons
                name={item.icon}
                size={16}
                color={
                  selected === item.id ? colors.primary : colors.muted
                }
              />
            ) : null}
            <Text
              style={[
                styles.choiceText,
                selected === item.id && styles.choiceTextSelected,
              ]}
            >
              {item.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    ) : (
      <Text style={styles.emptyChoice}>No verified options available.</Text>
    )}
  </View>
);

const ListHeading = ({ title, count }: { title: string; count: number }) => (
  <View style={styles.listHeading}>
    <Text style={styles.listHeadingTitle}>{title}</Text>
    <Text style={styles.listCount}>{count}</Text>
  </View>
);

const FormSheet = ({
  visible,
  title,
  subtitle,
  icon,
  onClose,
  onDismiss,
  children,
}: React.PropsWithChildren<{
  visible: boolean;
  title: string;
  subtitle: string;
  icon: string;
  onClose: () => void;
  onDismiss: () => void;
}>) => (
  <BottomSheet visible={visible} setVisible={onClose} onClose={onDismiss}>
    <View style={styles.formSheet}>
      <View style={styles.formSheetHeader}>
        <View style={styles.formHeaderIcon}>
          <Feather name={icon} size={19} color={colors.primary} />
        </View>
        <View style={styles.formHeaderCopy}>
          <Text style={styles.formSheetTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.formSheetSubtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Close form"
          onPress={onClose}
          style={styles.closeButton}
        >
          <Feather name="x" size={19} color={colors.ink} />
        </TouchableOpacity>
      </View>
      <ScrollView
        style={styles.formSheetScroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
        nestedScrollEnabled
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.formSheetContent}
      >
        {children}
      </ScrollView>
    </View>
  </BottomSheet>
);

const FormSectionHeader = ({
  icon,
  title,
  subtitle,
}: {
  icon: string;
  title: string;
  subtitle: string;
}) => (
  <View style={styles.formSectionHeader}>
    <View style={styles.formSectionIcon}>
      <Feather name={icon} size={15} color={colors.primary} />
    </View>
    <View style={styles.formSectionCopy}>
      <Text style={styles.formSectionTitle}>{title}</Text>
      <Text style={styles.formSectionSubtitle}>{subtitle}</Text>
    </View>
  </View>
);

const Status = ({ value }: { value: string }) => {
  const isGood = ['VERIFIED', 'Active', 'Available'].includes(value);
  const isBad = ['REJECTED', 'Inactive'].includes(value);
  const isMaintenance = value === 'Maintenance';
  const label =
    value === 'VERIFIED'
      ? 'Verified'
      : value === 'PENDING'
      ? 'Pending'
      : value === 'REJECTED'
      ? 'Rejected'
      : value;

  return (
    <View
      style={[
        styles.status,
        isGood && styles.statusGood,
        isBad && styles.statusBad,
        isMaintenance && styles.statusWarning,
      ]}
    >
      <Text
        style={[
          styles.statusText,
          isGood && styles.statusGoodText,
          isBad && styles.statusBadText,
          isMaintenance && styles.statusWarningText,
        ]}
      >
        {label}
      </Text>
    </View>
  );
};

const SocietyCard = ({
  society,
  onPress,
  entranceIndex,
}: {
  society: Society;
  onPress: () => void;
  entranceIndex: number;
}) => (
  <Card style={styles.assetCard}>
    <ListItemTouchableOpacity
      accessibilityLabel={`View ${society.name} details`}
      entranceIndex={entranceIndex}
      onPress={onPress}
      style={styles.assetSummary}
    >
      <View style={styles.assetCardHeader}>
        <View style={styles.assetIcon}>
          <Feather name="home" size={18} color={colors.primary} />
        </View>
        <View style={styles.assetTitleGroup}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {society.name}
          </Text>
          <Text style={styles.assetSubtitle}>Residential community</Text>
        </View>
        <Status value={society.status || 'PENDING'} />
      </View>
      <View style={styles.assetMetaRow}>
        <Feather name="map-pin" size={14} color={colors.primary} />
        <Text style={styles.detail} numberOfLines={2}>
          {society.address}, {society.city}
          {society.state ? `, ${society.state}` : ''}
        </Text>
      </View>
      {society.verificationNote ? (
        <Text style={styles.note} numberOfLines={2}>
          Admin note: {society.verificationNote}
        </Text>
      ) : null}
      <AssetCardFooter />
    </ListItemTouchableOpacity>
  </Card>
);

const FlatCard = ({
  flat,
  onPress,
  onEdit,
  onDelete,
  busy,
  entranceIndex,
  canManage,
}: {
  flat: Flat;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
  busy: boolean;
  entranceIndex: number;
  canManage: boolean;
}) => (
  <Card style={styles.assetCard}>
    <ListItemTouchableOpacity
      accessibilityLabel={`View flat ${flat.flatNumber} details`}
      entranceIndex={entranceIndex}
      onPress={onPress}
      style={styles.assetSummary}
    >
      <View style={styles.assetCardHeader}>
        <View style={styles.assetIcon}>
          <Feather name="grid" size={18} color={colors.primary} />
        </View>
        <View style={styles.assetTitleGroup}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {flat.block ? `${flat.block} · ` : ''}
            {flat.flatNumber}
          </Text>
          <Text style={styles.assetSubtitle} numberOfLines={1}>
            {label(flat.societyId)}
          </Text>
        </View>
        <Status value={flat.verificationStatus || 'PENDING'} />
      </View>
      <View style={styles.assetTagRow}>
        <View style={styles.assetTag}>
          <Feather name="layers" size={12} color={colors.primary} />
          <Text style={styles.assetTag}>{flat.flatType || 'Flat'}</Text>
        </View>
        <Status value={flat.status} />
        {flat.floorNumber !== undefined ? (
          <View style={styles.assetTag}>
            <Text style={styles.assetTag}>Floor {flat.floorNumber}</Text>
          </View>
        ) : null}
        {flat.area ? (
          <View style={styles.assetTag}>
            <Text style={styles.assetTag}>{flat.area} sq. ft.</Text>
          </View>
        ) : null}
      </View>
      {flat.verificationNote ? (
        <Text style={styles.note} numberOfLines={2}>
          Admin note: {flat.verificationNote}
        </Text>
      ) : null}
      <AssetCardFooter />
    </ListItemTouchableOpacity>
    {canManage ? (
      <View style={styles.assetActions}>
        <IconAction icon="edit-2" label="Edit flat" onPress={onEdit} />
        <IconAction
          icon="trash-2"
          label="Delete flat"
          onPress={onDelete}
          disabled={busy}
          danger
        />
      </View>
    ) : null}
  </Card>
);

const CarCard = ({
  car,
  onPress,
  onEdit,
  onDelete,
  busy,
  entranceIndex,
  canManage,
}: {
  car: Car;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
  busy: boolean;
  entranceIndex: number;
  canManage: boolean;
}) => (
  <Card style={styles.assetCard}>
    <ListItemTouchableOpacity
      accessibilityLabel={`View ${car.registrationNumber} details`}
      entranceIndex={entranceIndex}
      onPress={onPress}
      style={styles.assetSummary}
    >
      <View style={styles.assetCardHeader}>
        {car.imageUrl ? (
          <RemoteImage source={{ uri: car.imageUrl }} style={styles.carThumbnail} />
        ) : (
          <View style={styles.assetIcon}>
            <MaterialCommunityIcons
              name={carTypeIcons[car.carType]}
              size={20}
              color={colors.primary}
            />
          </View>
        )}
        <View style={styles.assetTitleGroup}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {car.registrationNumber}
          </Text>
          <Text style={styles.assetSubtitle} numberOfLines={1}>
            {car.make} {car.model}
          </Text>
        </View>
        <Status value={car.verificationStatus || 'PENDING'} />
      </View>
      <View style={styles.assetMetaRow}>
        <Feather name="map-pin" size={14} color={colors.primary} />
        <Text style={styles.detail} numberOfLines={1}>
          {label(car.societyId)} · {label(car.flatId)}
        </Text>
      </View>
      <View style={styles.assetTagRow}>
        <View style={styles.assetTag}>
          <MaterialCommunityIcons
            name={carTypeIcons[car.carType]}
            size={14}
            color={colors.primary}
          />
          <Text style={styles.assetTag}>{car.carType}</Text>
        </View>
        <View style={styles.assetTag}>
          <Text style={styles.assetTag}>{car.color}</Text>
        </View>
        <Status value={car.status} />
      </View>
      {car.verificationNote ? (
        <Text style={styles.note} numberOfLines={2}>
          Admin note: {car.verificationNote}
        </Text>
      ) : null}
      <AssetCardFooter />
    </ListItemTouchableOpacity>
    {canManage ? (
      <View style={styles.assetActions}>
        <IconAction icon="edit-2" label="Edit car" onPress={onEdit} />
        <IconAction
          icon="trash-2"
          label="Delete car"
          onPress={onDelete}
          disabled={busy}
          danger
        />
      </View>
    ) : null}
  </Card>
);

const AssetCardFooter = () => (
  <View style={styles.viewDetails}>
    <Text style={styles.viewDetailsText}>View full details</Text>
    <Feather name="chevron-right" size={16} color={colors.primary} />
  </View>
);

const AssetDetail = ({ title, value }: { title: string; value?: string }) => (
  <View style={styles.assetDetail}>
    <Text style={styles.assetDetailLabel}>{title}</Text>
    <Text style={styles.assetDetailValue}>{value || '—'}</Text>
  </View>
);

const AssetSection = ({
  icon,
  title,
  children,
}: React.PropsWithChildren<{ icon: string; title: string }>) => (
  <Card style={styles.detailSection}>
    <View style={styles.detailSectionHeading}>
      <View style={styles.detailSectionIcon}>
        <Feather name={icon} size={15} color={colors.primary} />
      </View>
      <Text style={styles.detailSectionTitle}>{title}</Text>
    </View>
    {children}
  </Card>
);

const IconAction = ({
  icon,
  label,
  onPress,
  disabled = false,
  danger = false,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) => {
  const action = useLoadingPress(onPress, false, disabled);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{
        disabled: action.isDisabled,
        busy: action.isLoading,
      }}
      disabled={action.isDisabled}
      onPress={action.onPress}
      style={[
        styles.iconAction,
        danger && styles.iconActionDanger,
        action.isDisabled && styles.iconActionDisabled,
      ]}
    >
      {action.isLoading ? (
        <MotionAwareActivityIndicator
          color={danger ? colors.danger : colors.primary}
        />
      ) : (
        <Feather
          name={icon}
          size={17}
          color={danger ? colors.danger : colors.primary}
        />
      )}
    </TouchableOpacity>
  );
};

const label = (value: RelatedEntity) => {
  if (typeof value === 'string') return 'Registered location';
  return (
    [value?.name, value?.block, value?.flatNumber].filter(Boolean).join(' ') ||
    'Registered location'
  );
};

const styles = StyleSheet.create({
  addButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  list: { gap: 10 },
  listHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  listHeadingTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  listCount: {
    minWidth: 22,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '800',
    color: colors.primaryDark,
    backgroundColor: colors.paleBlue,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: 'hidden',
  },
  activeFilters: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  activeFilterLabel: { fontSize: 12, fontWeight: '600', color: colors.muted },
  activeFilterChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  activeFilterText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  formSheet: {
    maxHeight: '96%',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    backgroundColor: colors.surface,
    paddingTop: 8,
  },
  formSheetHeader: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  formHeaderIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  formHeaderCopy: { flex: 1, gap: 4 },
  formSheetTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  formSheetSubtitle: { fontSize: 12, lineHeight: 16, color: colors.muted },
  closeButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.canvas,
  },
  formSheetContent: { gap: 12, padding: 16, paddingBottom: 28 },
  formSheetScroll: { flexShrink: 1 },
  formSection: { gap: 12, borderRadius: 8, padding: 12 },
  formSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 2,
  },
  formSectionIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  formSectionCopy: { flex: 1, gap: 2 },
  formSectionTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  formSectionSubtitle: { fontSize: 12, lineHeight: 16, color: colors.muted },
  emptyRegistration: { alignItems: 'flex-start', gap: 8, borderRadius: 8 },
  emptyRegistrationIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  assetCard: { gap: 10, borderRadius: 8, paddingVertical: 14, padding: 12 },
  assetCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  assetIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  assetTitleGroup: { flex: 1, gap: 4 },
  assetSubtitle: { fontSize: 12, color: colors.muted },
  carThumbnail: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: colors.canvas,
  },
  assetMetaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  assetTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  assetTag: {
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: colors.canvas,
  },
  assetTagText: { fontSize: 12, fontWeight: '700', color: colors.muted },
  assetActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  assetSummary: { gap: 8 },
  viewDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 34,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 6,
  },
  viewDetailsText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  assetDetailHeroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  detailHero: { gap: 14, borderRadius: 8, padding: 16 },
  detailHeroIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  detailHeroMeta: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 8,
    backgroundColor: colors.canvas,
  },
  detailHeroMetaText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    color: colors.ink,
  },
  detailSection: { gap: 6, borderRadius: 8, padding: 12 },
  detailSectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  detailSectionIcon: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  detailSectionTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  assetDetail: {
    gap: 4,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  assetDetailLabel: { fontSize: 12, fontWeight: '600', color: colors.muted },
  assetDetailValue: { fontSize: 14, lineHeight: 20, color: colors.ink },
  carDetailImage: {
    width: '100%',
    height: 180,
    borderRadius: 8,
    backgroundColor: colors.canvas,
  },
  qrCodePanel: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  qrCopy: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    textAlign: 'center',
  },
  qrCodeImage: {
    width: 280,
    height: 280,
    maxWidth: '100%',
    backgroundColor: colors.white,
  },
  carDetailPlaceholder: {
    width: '100%',
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.ink,
    flexShrink: 1,
  },
  detail: { fontSize: 14, lineHeight: 20, color: colors.muted },
  note: { fontSize: 14, color: colors.danger },
  status: {
    backgroundColor: colors.warningSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  statusText: { fontSize: 12, fontWeight: '800', color: colors.warning },
  statusGood: { backgroundColor: colors.successSoft },
  statusBad: { backgroundColor: colors.dangerSoft },
  statusWarning: { backgroundColor: colors.warningSoft },
  statusGoodText: { color: colors.success },
  statusBadText: { color: colors.danger },
  statusWarningText: { color: colors.warning },
  fieldLabel: { fontSize: 14, color: colors.ink, fontWeight: '700' },
  choiceGroup: { gap: 8 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.white,
  },
  choiceSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.paleBlue,
  },
  choiceText: { fontSize: 14, color: colors.ink },
  choiceTextSelected: { fontWeight: '700', color: colors.primaryDark },
  emptyChoice: { fontSize: 14, color: colors.muted },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 6 },
  iconAction: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  iconActionDanger: { backgroundColor: '#FDECEA' },
  iconActionDisabled: { opacity: 0.45 },
  carImagePreview: {
    width: '100%',
    height: 160,
    borderRadius: 8,
    backgroundColor: colors.canvas,
  },
});

export default CustomerAssetsScreen;
